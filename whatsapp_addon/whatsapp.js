const EventEmitter = require("eventemitter2");
const axios = require("axios");

// Detailed decryption tracing is disabled. Keep these hooks for debugging.
// const {
//   createBaileysDiagnosticLogger,
//   createMessageUpsertDiagnostic,
//   createRawMessageDiagnostic,
//   createReceiptDiagnostic,
// } = require("./decryption-diagnostics");
const {
  attachLidSenderReceipts,
  createDeliveredMessages,
} = require("./lid-sender-receipts");
const {
  attachServerSyncMonitor,
  createAppStateLogger,
} = require("./app-state-sync");
const { attachEventBufferFlush } = require("./event-buffer-flush");
const { ChatArchiveStore } = require("./chat-archive-store");
const { ContactSnapshotError, fetchContactSnapshot, SNAPSHOT_TIMEOUT_MS } = require("./contact-snapshot");
const { MessageDedupe } = require("./message-dedupe");
const { MessageRetryCache } = require("./message-retry-cache");
const { attachOfflineSyncMonitor } = require("./offline-sync");
const { PollStore } = require("./poll-store");
const {
  PairingActionError,
  PairingSession,
  clearUnregisteredPairing,
  normalizePairingPhone,
} = require("./pairing");
const { chatReadsFrom, messageStatusesFrom } = require("./receipts");
const { QUERY_TIMEOUT_MS, withTimeout } = require("./timeout");
const {
  RequestValidationError,
  normalizeCallId,
  normalizeCallerJid,
  normalizeGroupJid,
  normalizePhoneJid,
  normalizeProfileJid,
  requireString,
} = require("./validation");

const MessageType = {
  text: "conversation",
  location: "locationMessage",
  liveLocation: "liveLocationMessage",
  image: "imageMessage",
  video: "videoMessage",
  document: "documentMessage",
  contact: "contactMessage",
};

const DIRECT_JID_PATTERNS = [
  /^[1-9]\d{4,14}@s\.whatsapp\.net$/,
  /^\d[\d-]{3,62}\d@g\.us$/,
  /^(?:status|\d{5,30})@broadcast$/,
  /^[1-9]\d{4,30}@lid$/,
];

const isPlainObject = (value) =>
  !!value && typeof value === "object" && !Array.isArray(value);

const isSocketVersion = (version) =>
  Array.isArray(version) && version.length === 3 && version.every(Number.isInteger);

const USER_JID_PATTERN = /^[1-9]\d{4,14}@s\.whatsapp\.net$/;
const LID_JID_PATTERN = /^[1-9]\d{4,30}@lid$/;
const GROUP_JID_PATTERN = /^\d[\d-]{3,62}\d@g\.us$/;
const GROUP_ADMIN_ROLES = new Set(["admin", "superadmin"]);
// Seconds; rejects zero, negatives, NaN and values past the year 2100.
const MAX_UNIX_SECONDS = 4_102_444_800;
// Bound the fresh socket a phone code waits for, including its reconnect.
const PAIRING_HANDSHAKE_TIMEOUT_MS = 15_000;
// WhatsApp answers lookups of hidden or missing profile data with these codes.
const UNAVAILABLE_CODES = new Set([401, 403, 404]);

/** Report that a stop or logout ended the connection a pairing request was waiting for. */
const pairingChangedError = () =>
  new PairingActionError(409, "pairing_changed", "The pairing session changed. Refresh the page before trying again.");

// Baileys only advances these counters, so a late update must not move them back.
const GROWING_CREDENTIALS = ["nextPreKeyId", "firstUnuploadedPreKeyId", "accountSyncCounter", "lastAccountSyncTimestamp"];

/** Apply a partial credential update as Baileys does, keeping the higher value of each counter. */
const mergeCredentialUpdate = (creds, update) => {
  const counters = GROWING_CREDENTIALS
    .filter((key) => Number.isFinite(creds[key]) && Number.isFinite(update[key]))
    .map((key) => [key, Math.max(creds[key], update[key])]);
  Object.assign(creds, update, Object.fromEntries(counters));
};

const optionalString = (value) =>
  typeof value === "string" && value !== "" ? value : null;

const normalizeBusinessProfile = (profile) => {
  if (!isPlainObject(profile)) return null;
  return {
    description: optionalString(profile.description),
    category: optionalString(profile.category),
    email: optionalString(profile.email),
    website: Array.isArray(profile.website)
      ? profile.website.filter((site) => typeof site === "string" && site).slice(0, 5)
      : [],
    address: optionalString(profile.address),
  };
};

// Identifiers WhatsApp omits, or reports in an unexpected form, become null so
// one unusual participant cannot fail the whole group lookup.
const optionalIdentifier = (value, pattern) =>
  typeof value === "string" && pattern.test(value) ? value : null;

const optionalText = (value) => {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") throw new WhatsappProtocolError();
  return value;
};

const optionalIsoTimestamp = (value) => {
  if (value === undefined || value === null) return null;
  const seconds = typeof value === "number" ? value : Number(value);
  if (!Number.isInteger(seconds) || seconds <= 0 || seconds > MAX_UNIX_SECONDS) {
    return null;
  }
  return new Date(seconds * 1000).toISOString();
};

// Reduce a Baileys GroupMetadata object to the stable action response shape.
// Only the identifier and subject are mandatory; everything else degrades to
// null or a default so partial upstream data still yields the group name.
const normalizeGroupMetadata = (metadata, jid) => {
  if (
    !isPlainObject(metadata) ||
    metadata.id !== jid ||
    typeof metadata.subject !== "string"
  ) {
    throw new WhatsappProtocolError();
  }

  const participants =
    metadata.participants === undefined ? [] : metadata.participants;
  if (!Array.isArray(participants)) {
    throw new WhatsappProtocolError();
  }
  const members = participants.map((participant) => {
    if (!isPlainObject(participant)) {
      throw new WhatsappProtocolError();
    }
    return {
      jid: optionalIdentifier(participant.jid, USER_JID_PATTERN),
      lid: optionalIdentifier(participant.lid, LID_JID_PATTERN),
      admin: GROUP_ADMIN_ROLES.has(participant.admin) ? participant.admin : null,
    };
  });

  return {
    jid,
    subject: metadata.subject,
    description: optionalText(metadata.desc),
    owner:
      optionalIdentifier(metadata.ownerJid, USER_JID_PATTERN) ??
      optionalIdentifier(metadata.owner, USER_JID_PATTERN) ??
      optionalIdentifier(metadata.owner, LID_JID_PATTERN),
    created_at: optionalIsoTimestamp(metadata.creation),
    size:
      Number.isInteger(metadata.size) && metadata.size >= 0
        ? metadata.size
        : members.length,
    announce_only: metadata.announce === true,
    admins_only_settings: metadata.restrict === true,
    is_community: metadata.isCommunity === true,
    parent_community: optionalIdentifier(metadata.linkedParent, GROUP_JID_PATTERN),
    participants: members,
  };
};

const normalizeRecipientJid = (value) => {
  const recipient = requireString(value, "recipient", { maxLength: 128 });

  if (/^\+?[1-9]\d{4,14}$/.test(recipient)) {
    return normalizePhoneJid(recipient);
  }

  if (DIRECT_JID_PATTERNS.some((pattern) => pattern.test(recipient))) {
    return recipient;
  }

  throw new RequestValidationError("The WhatsApp recipient is invalid.");
};

const isDirectJid = (value) =>
  DIRECT_JID_PATTERNS.some((pattern) => pattern.test(value));

const safeUpstreamCode = (error) => {
  const code =
    error?.output?.payload?.statusCode ??
    error?.output?.statusCode ??
    error?.statusCode;

  return Number.isInteger(code) ? code : "unknown";
};

class WhatsappNumberNotFoundError extends Error {
  constructor() {
    super("The phone number is not registered on WhatsApp.");
    this.name = "WhatsappNumberNotFoundError";
    this.code = 404;
  }
}

class WhatsappDisconnectedError extends Error {
  constructor() {
    super("The WhatsApp client is not connected.");
    this.name = "WhatsappDisconnectedError";
    this.code = 503;
  }
}

class WhatsappUpstreamError extends Error {
  constructor(operation = "request", upstreamCode = "unknown") {
    super(`WhatsApp could not complete the ${operation}.`);
    this.name = "WhatsappUpstreamError";
    this.code = 502;
    this.upstreamCode = upstreamCode;
  }
}

class WhatsappProtocolError extends WhatsappUpstreamError {
  constructor() {
    super("request", "malformed_response");
    this.name = "WhatsappProtocolError";
  }
}

// Retain the old export name for consumers that imported it directly.
class WhatsappError extends WhatsappUpstreamError {
  constructor(upstreamCode = "unknown") {
    super("request", upstreamCode);
    this.name = "WhatsappError";
  }
}

// Keep protocol context out of Home Assistant, including inside message wrappers
// and quoted messages. Retry and poll stores take their copies before this runs.
const stripMessageContext = (content, seen = new WeakSet()) => {
  if (!content || typeof content !== "object" || content instanceof Uint8Array || seen.has(content)) return;
  seen.add(content);
  delete content.messageContextInfo;
  for (const value of Object.values(content)) stripMessageContext(value, seen);
};

class WhatsappClient extends EventEmitter {
  #conn;
  #path;
  #refreshInterval;
  #sendPresenceUpdateInterval;
  #reconnectTimer;
  #connectPromise;
  #timeout;
  #attempts;
  #messageDedupe;
  #retryCache;
  #offline;
  #refreshMs;
  #baileys;
  #socketLogger;
  // #decryptionDiagnostics;
  #lidSenderReceipts;
  #lidDelivered;
  #eventBufferFlush;
  #offlineSync;
  #serverSync;
  #archiveStore;
  #archiveListeners;
  #contactListeners;
  #contactsRequest;
  #pollStore;
  #pairingSession;
  #pairingHandshake;
  #credentials;
  #credentialWrite = Promise.resolve();
  #cacheLoad = Promise.resolve();
  #stops = 0;

  #status = {
    attempt: 0,
    connected: false,
    disconnected: false,
    reconnecting: false,
  };

  #toMilliseconds = (hours, minutes, seconds) =>
    (hours * 60 * 60 + minutes * 60 + seconds) * 1000;

  constructor({
    path,
    timeout = 1_000,
    attempts = Infinity,
    offline = true,
    refreshMs,
    baileys,
    socketLogger,
    // decryptionDiagnostics = false,
    autoConnect = true,
  }) {
    super();

    if (typeof path !== "string" || !path) {
      throw new TypeError("A session path is required.");
    }

    this.#path = path;
    this.#timeout = timeout;
    this.#attempts = attempts;
    this.#offline = offline;
    this.#refreshMs = refreshMs || this.#toMilliseconds(6, 0, 0);
    this.#messageDedupe = new MessageDedupe();
    this.#baileys = baileys || import("@whiskeysockets/baileys");
    this.#socketLogger = socketLogger || require("pino")({ level: "silent" });
    // this.#decryptionDiagnostics = decryptionDiagnostics === true;
    // if (!socketLogger && this.#decryptionDiagnostics) {
    //   this.#socketLogger = createBaileysDiagnosticLogger({
    //     emit: (diagnostic) => this.emit("decryption_diagnostic", diagnostic),
    //   });
    // }

    this.#archiveStore = new ChatArchiveStore({
      directory: path,
      onError: () => this.#socketLogger.warn?.("Chat archive cache could not be loaded or saved."),
    });
    this.#pollStore = new PollStore({
      directory: path,
      onError: () => this.#socketLogger.warn?.("Poll cache could not be loaded or saved."),
    });

    if (autoConnect) {
      void this.connect().catch((error) => this.#handleConnectFailure(error));
    }
  }

  connect = async () => {
    if (this.#status.connected) return;
    if (this.#connectPromise) return this.#connectPromise;

    clearTimeout(this.#reconnectTimer);
    this.#connectPromise = this.#connect();
    try {
      await this.#connectPromise;
    } finally {
      this.#connectPromise = undefined;
    }
  };

  /** Connect the account and attach handlers to its current Baileys socket. */
  #connect = async () => {
    const stops = this.#stops;
    this.#pairingSession?.close();
    await this.#credentialWrite;
    if (stops !== this.#stops) return;
    const baileys = await this.#baileys;
    if (stops !== this.#stops) return;
    this.#baileys = baileys;
    const {
      default: makeWASocket,
      fetchLatestBaileysVersion,
      fetchLatestWaWebVersion,
      useMultiFileAuthState,
      proto,
    } = baileys;
    if (
      typeof makeWASocket !== "function" ||
      typeof fetchLatestBaileysVersion !== "function" ||
      typeof useMultiFileAuthState !== "function"
    ) {
      throw new WhatsappProtocolError();
    }

    let version;
    const hasLiveLookup = typeof fetchLatestWaWebVersion === "function";
    // Keep both lookups within the existing budget for fresh phone pairing.
    const lookupTimeout = hasLiveLookup ? QUERY_TIMEOUT_MS / 2 : QUERY_TIMEOUT_MS;
    if (hasLiveLookup) {
      const live = await fetchLatestWaWebVersion({ timeout: lookupTimeout }).catch(() => undefined);
      if (stops !== this.#stops) return;
      if (live?.isLatest === true && isSocketVersion(live.version)) {
        version = live.version;
      }
    }
    if (!version) {
      const fallback = await fetchLatestBaileysVersion({ timeout: lookupTimeout });
      if (stops !== this.#stops) return;
      if (!isSocketVersion(fallback?.version)) throw new WhatsappProtocolError();
      version = fallback.version;
    }

    const authResult = await useMultiFileAuthState(this.#path);
    if (stops !== this.#stops) return;
    if (
      !authResult ||
      !authResult.state ||
      typeof authResult.saveCreds !== "function"
    ) {
      throw new WhatsappProtocolError();
    }
    /** Serialize writes so cleanup cannot be overwritten by an earlier credential event. */
    const saveCredentials = (state) => {
      this.#credentialWrite = this.#credentialWrite
        .then(() => authResult.saveCreds(state))
        .catch((error) => this.emit("client_error", new WhatsappUpstreamError("credential update", safeUpstreamCode(error))));
      return this.#credentialWrite;
    };
    // Each connection loads its own copy, so updates from a replaced socket must be folded into this one.
    this.#credentials = { creds: authResult.state.creds, save: saveCredentials };

    if (clearUnregisteredPairing(authResult.state.creds)) {
      // A reset must wait for cleanup already writing, and cancel cleanup not yet started.
      const cleanup = this.#credentialWrite.then(() => {
        if (stops === this.#stops) return authResult.saveCreds();
      });
      this.#credentialWrite = cleanup.catch(() => {});
      await cleanup;
      if (stops !== this.#stops) return;
    }

    const retryCache = (this.#retryCache ||= new MessageRetryCache({
      codec: proto?.Message,
    }));
    const cacheLoad = this.#loadSessionCaches(authResult.state.creds?.me?.id, stops);
    this.#cacheLoad = cacheLoad.catch(() => {});
    await cacheLoad;
    // A stop during this attempt, such as a recovery pause, must not leave a live socket behind.
    if (stops !== this.#stops) return;
    const browser = ["Home Assistant", "Chrome", "20.0.04"];
    const socket = (this.#conn = makeWASocket({
      version,
      auth: authResult.state,
      syncFullHistory: false,
      markOnlineOnConnect: !this.#offline,
      logger: createAppStateLogger(this.#socketLogger, (event) =>
        this.#emitAppStateSync(event, authResult.state.creds?.me)
      ),
      generateHighQualityLinkPreview: true,
      browser,
      defaultQueryTimeoutMs: undefined,
      getMessage: async (key) => {
        const message =
          this.#retryCache === retryCache ? retryCache.get(key) : undefined;
        // this.#emitDecryptionDiagnostic(() => ({
        //   source: "message_retry_cache",
        //   operation: "lookup",
        //   key: { ...key },
        //   hit: !!message,
        //   ...retryCache.stats,
        // }));
        return message;
      },
    }));
    if (!this.#conn?.ev || typeof this.#conn.ev.on !== "function") {
      throw new WhatsappProtocolError();
    }
    this.#pairingSession = new PairingSession({
      socket,
      browser,
      creds: authResult.state.creds,
      saveCreds: saveCredentials,
      onUpdate: (state) => {
        if (this.#conn === socket) this.emit("pairing_update", state);
      },
    });
    this.#closeSocketWatchers();
    const contactListeners = new Map();
    for (const source of ["messaging-history.set", "contacts.upsert", "contacts.update"]) {
      /** Forward a detached contact batch from the active socket without lookups. */
      const listener = (payload) => {
        const contacts = source === "messaging-history.set" ? payload?.contacts : payload;
        if (this.#conn !== socket || this.#status.disconnected ||
            !Array.isArray(contacts) || contacts.length === 0) return;
        this.emit("contacts_sync", { source, contacts: structuredClone(contacts) });
      };
      contactListeners.set(source, listener);
      socket.ev.on(source, listener);
    }
    /** Remove contact listeners when their socket is retired. */
    this.#contactListeners = () => {
      for (const [source, listener] of contactListeners) socket.ev.off(source, listener);
    };
    const updateArchives = (chats) => {
      if (this.#conn === socket && !this.#status.disconnected) this.#archiveStore.update(chats);
    };
    const archiveListeners = {
      "messaging-history.set": (history) => updateArchives(history?.chats),
      "chats.upsert": updateArchives,
      "chats.update": updateArchives,
      "chats.delete": (ids) => {
        if (this.#conn === socket && !this.#status.disconnected) this.#archiveStore.delete(ids);
      },
    };
    for (const [event, listener] of Object.entries(archiveListeners)) socket.ev.on(event, listener);
    this.#archiveListeners = () => {
      for (const [event, listener] of Object.entries(archiveListeners)) socket.ev.off(event, listener);
    };
    this.#offlineSync = attachOfflineSyncMonitor({
      socket,
      onReport: (report) => {
        if (this.#conn === socket) this.emit("offline_sync", report);
      },
    });
    this.#serverSync = attachServerSyncMonitor({
      socket,
      onReport: (report) => {
        if (this.#conn === socket) this.emit("app_state_sync", report);
      },
    });
    // Kept across reconnects: a copy of a message decrypted on the previous
    // socket is exactly what WhatsApp replays after the reconnect.
    this.#lidDelivered ||= createDeliveredMessages();
    this.#closeLidSenderReceipts();
    this.#lidSenderReceipts = attachLidSenderReceipts({
      socket,
      delivered: this.#lidDelivered,
      isCurrent: () => this.#conn === socket && !this.#status.disconnected,
      // onDiagnostic: (diagnostic) => this.#emitDecryptionDiagnostic(() => diagnostic),
    });
    // Register before the connection opens and before HA consumers strip context.
    socket.ev.on("messages.upsert", ({ messages }) => {
      if (this.#conn !== socket) return;
      for (const message of messages || []) {
        if (!this.#status.disconnected) this.#rememberPoll(message);
        if (this.#retryCache === retryCache) this.#cacheRetryMessage(message);
      }
    });
    // if (this.#decryptionDiagnostics && typeof this.#conn.ws?.on === "function") {
    //   this.#conn.ws.on("CB:message", (node) => {
    //     this.#emitDecryptionDiagnostic(() => createRawMessageDiagnostic(node));
    //   });
    //   for (const event of ["CB:receipt", "CB:ack,class:message"]) {
    //     this.#conn.ws.on(event, (node) => {
    //       this.#emitDecryptionDiagnostic(() => createReceiptDiagnostic(node));
    //     });
    //   }
    // }

    this.#conn.ev.on("creds.update", (state) => {
      if (stops !== this.#stops) return;
      const current = this.#credentials;
      if (current?.creds !== authResult.state.creds) {
        // A replaced socket can still finish work, such as storing a new app state key. Its whole
        // credentials object is stale, but a partial update belongs in the newer connection's copy.
        if (current && isPlainObject(state) && state !== authResult.state.creds) {
          mergeCredentialUpdate(current.creds, state);
          void current.save(current.creds);
        }
        return;
      }
      if (state?.me?.id && (!state.pairingCode || authResult.state.creds?.registered === true)) {
        if (this.#conn === socket) {
          this.#archiveStore.setOwner(state.me.id);
          this.#pollStore.setOwner(state.me.id);
        }
        this.emit("pair", {
          phone: state.me.id.split(":")[0],
          name: state.me.name,
        });
      }

      void saveCredentials(state);
    });

    this.#conn.ev.on("connection.update", (event) => {
      if (this.#conn === socket && stops === this.#stops) this.#onConnectionUpdate(event);
    });
  };

  /** Finish active cache reads before reset, and skip subsequent loads after a stop. */
  #loadSessionCaches = async (account, stops) => {
    await this.#archiveStore.load(account);
    if (stops !== this.#stops) return;
    await this.#pollStore.load(account);
  };

  #handleConnectFailure = (error) => {
    const safeError =
      error instanceof WhatsappUpstreamError
        ? error
        : new WhatsappUpstreamError("connection", safeUpstreamCode(error));
    this.emit("client_error", safeError);
    this.#status.connected = false;
    this.#status.reconnecting = true;
    this.#scheduleReconnect();
  };

  disconnect = async (reconnect = false) => {
    if (!reconnect) {
      this.#stops += 1;
      this.#cancelPairingHandshake();
    }
    this.#pairingSession?.close();
    this.#closeLidSenderReceipts();
    this.#closeSocketWatchers();
    clearInterval(this.#refreshInterval);
    clearInterval(this.#sendPresenceUpdateInterval);
    clearTimeout(this.#reconnectTimer);

    this.#status.connected = false;
    this.#status.disconnected = !reconnect;
    this.#status.reconnecting = !!reconnect;
    if (!reconnect) {
      this.#clearRetryCache();
      this.#lidDelivered = undefined;
    }

    if (this.#conn && typeof this.#conn.end === "function") {
      await this.#conn.end();
    }
    await this.#cacheLoad;
    await this.#archiveStore.flush();
    await this.#pollStore.flush();
    await this.#credentialWrite;
  };

  /** Request a phone-number code on a fresh socket so it lasts the full pairing window. */
  requestPairingCode = async (phoneNumber) => {
    if (!this.#pairingSession) throw new PairingActionError(409, "pairing_unavailable", "Wait for a QR code before requesting a pairing code.");
    const phone = normalizePairingPhone(phoneNumber);
    const session = await this.#restartPairing(true);
    return session.requestCode(phone);
  };

  /** Restart an unfinished pairing handshake to display a fresh QR code. */
  useQrPairing = async () => {
    if (!this.#pairingSession) throw new PairingActionError(409, "pairing_unavailable", "Wait for the pairing page to be ready, then try again.");
    await this.#restartPairing(false);
  };

  /** Replace an unpaired socket; a phone code takes its handshake instead of showing its QR. */
  #restartPairing = async (forPhoneCode) => {
    const previous = this.#pairingSession;
    previous.requireAvailable();
    if (this.#pairingHandshake) throw new PairingActionError(409, "pairing_busy", "A pairing request is already in progress.");
    if (!forPhoneCode) {
      await this.#reconnectForPairing();
      return undefined;
    }
    let handshake;
    const ready = new Promise((resolve, reject) => {
      handshake = this.#pairingHandshake = { previous, resolve, reject };
    });
    // A stop can reject the handshake before the reconnect below returns it.
    ready.catch(() => {});
    try {
      return await withTimeout((async () => {
        await this.#reconnectForPairing();
        return ready;
      })(), "Pairing handshake", PAIRING_HANDSHAKE_TIMEOUT_MS);
    } catch (error) {
      if (error instanceof PairingActionError) throw error;
      throw new PairingActionError(502, "pairing_failed", "WhatsApp could not generate a pairing code. Try again.");
    } finally {
      if (this.#pairingHandshake === handshake) this.#pairingHandshake = undefined;
    }
  };

  /** Reopen the socket for pairing with the usual retries, unless the client is stopped meanwhile. */
  #reconnectForPairing = async () => {
    await this.disconnect(true);
    if (!this.#status.disconnected) {
      try {
        await this.connect();
      } catch (error) {
        // Calling connect() cancelled the reconnect that disconnect(true) scheduled.
        this.#handleConnectFailure(error);
        throw error;
      }
    }
    if (this.#status.disconnected) throw pairingChangedError();
  };

  /** Fail a phone-code request at once when no fresh socket will come to answer it. */
  #cancelPairingHandshake = () => {
    const handshake = this.#pairingHandshake;
    this.#pairingHandshake = undefined;
    handshake?.reject(pairingChangedError());
  };

  restart = async () => {
    this.emit("restart");
    await this.disconnect(true);
  };

  #assertConnected = () => {
    if (
      this.#status.disconnected ||
      !this.#status.connected ||
      !this.#conn
    ) {
      throw new WhatsappDisconnectedError();
    }
  };

  #getMessageType = (message) => {
    if (!message?.message) return undefined;
    return Object.keys(message.message).find(
      (key) => key !== "messageContextInfo"
    );
  };

  getMediaContent = (message) => {
    if (message?.key?.fromMe) return undefined;
    const content = this.#baileys.extractMessageContent(message?.message);
    return content?.imageMessage || content?.audioMessage || content?.videoMessage ||
      content?.documentMessage || content?.stickerMessage;
  };

  downloadMedia = async (message, { signal, timeoutMs }) => {
    this.#assertConnected();
    signal.throwIfAborted();
    const socket = this.#conn;
    const sources = new Set();
    let output;
    let earlyError;
    let rejectEarly;
    let onAbort;
    const aborted = new Promise((resolve, reject) => {
      rejectEarly = reject;
      onAbort = () => {
        for (const source of sources) source.destroy();
        reject(signal.reason);
      };
      signal.addEventListener("abort", onAbort, { once: true });
    });
    const download = this.#baileys.downloadMediaMessage(
      message,
      "stream",
      { options: {
        signal, timeout: timeoutMs,
        adapter: async (config) => {
          let response;
          try {
            response = await axios.getAdapter(axios.defaults.adapter)(config);
          } catch (error) {
            error.response?.data?.destroy?.();
            throw error;
          }
          const source = response.data;
          sources.add(source);
          // Baileys 6.x pipes the HTTP source into its decryptor without forwarding
          // source errors. Bridge those errors and close HTTP on early size/abort failures.
          source.on("error", (error) => {
            earlyError = error;
            output?.destroy(error);
            rejectEarly(error);
          });
          return response;
        },
      } },
      {
        // The library's reupload log otherwise includes the private message key.
        logger: { info() {} },
        reuploadRequest: (value) => {
          signal.throwIfAborted();
          return socket.updateMediaMessage(value);
        },
      }
    ).then((stream) => {
      output = stream;
      // A reupload may finish after cancellation. Never leave its stream running.
      stream.on("error", () => {});
      stream.once("close", () => {
        for (const source of sources) source.destroy();
      });
      if (signal.aborted || earlyError) {
        stream.destroy();
        throw signal.aborted ? signal.reason : earlyError;
      }
      return stream;
    });
    try {
      return await Promise.race([download, aborted]);
    } catch (error) {
      earlyError = error;
      for (const source of sources) source.destroy();
      throw error;
    } finally {
      signal.removeEventListener("abort", onAbort);
    }
  };

  #summarizeMessage = (message) => ({
    hasMessage: !!message?.message,
    fromMe: !!message?.key?.fromMe,
    messageId: message?.key?.id,
    remoteJid: message?.key?.remoteJid,
    participant: message?.key?.participant,
    type: this.#getMessageType(message),
    messageStubType: message?.messageStubType,
    messageTimestamp: message?.messageTimestamp,
  });

  // #emitDecryptionDiagnostic = (factory) => {
  //   if (!this.#decryptionDiagnostics) return;
  //   try {
  //     this.emit("decryption_diagnostic", factory());
  //   } catch {
  //     // Optional diagnostics must never interrupt WhatsApp message processing.
  //   }
  // };

  #emitAppStateSync = (event, me) => {
    try {
      this.emit(
        "app_state_sync",
        event.type === "action"
          ? { ...event, self: { id: me?.id, lid: me?.lid } }
          : event
      );
    } catch {
      // Diagnostics must never interrupt Baileys' app-state processing.
    }
  };

  #cacheRetryMessage = (message) => {
    if (!this.#retryCache || message?.key?.fromMe !== true) return;
    const result = this.#retryCache.put(message);
    // this.#emitDecryptionDiagnostic(() => ({
    //   source: "message_retry_cache",
    //   operation: "store",
    //   key: { ...message.key },
    //   ...result,
    //   ...this.#retryCache.stats,
    // }));
  };

  #rememberPoll = (message) => {
    try {
      this.#pollStore.remember(message, this.#baileys);
    } catch {
      // Poll bookkeeping must never interrupt message processing.
    }
  };

  // Returns undefined for anything but a poll vote.
  #decodePollVote = (message, me) => {
    try {
      const { extractMessageContent, decryptPollVote } = this.#baileys;
      return this.#pollStore.decode(message, { extractMessageContent, decryptPollVote, me });
    } catch {
      return undefined;
    }
  };

  #closeLidSenderReceipts = () => {
    this.#lidSenderReceipts?.close();
    this.#lidSenderReceipts = undefined;
  };

  /** Release the contact, archive, and synchronization listeners for this socket. */
  #closeSocketWatchers = () => {
    this.#contactListeners?.();
    this.#contactListeners = undefined;
    this.#archiveListeners?.();
    this.#archiveListeners = undefined;
    this.#eventBufferFlush?.close();
    this.#eventBufferFlush = undefined;
    this.#offlineSync?.close();
    this.#offlineSync = undefined;
    this.#serverSync?.close();
    this.#serverSync = undefined;
  };

  #clearRetryCache = () => {
    this.#retryCache?.close();
    this.#retryCache = undefined;
  };

  #scheduleReconnect = () => {
    if (
      this.#status.attempt >= this.#attempts ||
      this.#status.disconnected
    ) {
      this.#status.reconnecting = false;
      this.#status.disconnected = true;
      return;
    }

    this.#status.attempt += 1;
    clearTimeout(this.#reconnectTimer);
    this.emit("reconnect_scheduled", {
      attempt: this.#status.attempt,
      delayMs: this.#timeout,
    });
    this.#reconnectTimer = setTimeout(() => {
      void this.connect().catch((error) => this.#handleConnectFailure(error));
    }, this.#timeout);
    this.#reconnectTimer.unref?.();
  };

  #onConnectionUpdate = (event) => {
    if (event?.qr && this.#pairingSession?.onQr()) {
      const handshake = this.#pairingHandshake;
      if (handshake && handshake.previous !== this.#pairingSession) {
        // The waiting phone-code request owns this fresh handshake, so its QR stays hidden.
        this.#pairingHandshake = undefined;
        handshake.resolve(this.#pairingSession);
      } else {
        this.emit("qr", event.qr);
      }
    }
    if (event?.isNewLogin || event?.connection === "open") this.#pairingSession?.complete();
    if (event?.connection === "open") this.#onConnected();
    else if (event?.connection === "close") this.#onDisconnected(event);
  };

  #onConnected = () => {
    if (this.#status.connected) return;

    this.#status.attempt = 0;
    this.#status.connected = true;
    this.#status.disconnected = false;
    this.#status.reconnecting = false;

    clearInterval(this.#refreshInterval);
    this.#refreshInterval = setInterval(() => {
      void this.restart().catch((error) => this.#handleConnectFailure(error));
    }, this.#refreshMs);
    this.#refreshInterval.unref?.();

    if (this.#offline) {
      void this.setSendPresenceUpdateInterval("unavailable").catch((error) => {
        this.emit(
          "client_error",
          error instanceof WhatsappUpstreamError
            ? error
            : new WhatsappUpstreamError(
                "presence update",
                safeUpstreamCode(error)
              )
        );
      });
    }

    const me = () => this.#conn?.authState?.creds?.me || this.#conn?.user;
    this.#conn.ev.on("messages.upsert", async ({ messages, type, requestId }) => {
      // if (this.#decryptionDiagnostics) {
      //   for (const message of messages || []) {
      //     this.#emitDecryptionDiagnostic(() =>
      //       createMessageUpsertDiagnostic(message, { type, requestId })
      //     );
      //   }
      // }
      this.emit("msg_upsert", {
        count: messages?.length || 0,
        type,
        requestId,
        messages: (messages || []).map((message) =>
          this.#summarizeMessage(message)
        ),
      });

      for (const message of messages || []) {
        if (!message?.message) {
          this.emit("msg_ignored", {
            reason: "missing_message",
            message: this.#summarizeMessage(message),
          });
          continue;
        }

        stripMessageContext(message.message);
        const messageType = this.#getMessageType(message);
        if (!messageType) {
          this.emit("msg_ignored", {
            reason: "missing_message_type",
            message: this.#summarizeMessage(message),
          });
          continue;
        }

        const dedupeResult = this.#messageDedupe.check(message, messageType);
        if (dedupeResult.duplicate) {
          this.emit("msg_duplicate", dedupeResult);
          continue;
        }

        if (dedupeResult.collision) {
          this.emit("msg_dedupe_collision", dedupeResult);
        }

        const pollVote = this.#decodePollVote(message, me());
        this.emit(message.key?.fromMe ? "msg_sent" : "msg", {
          type: pollVote ? "pollUpdateMessage" : messageType,
          ...message,
          chat_archived: this.#archiveStore.get(message.key?.remoteJid),
          ...(pollVote ? { poll_vote: pollVote } : {}),
        });
      }
    });

    this.#conn.ev.on("presence.update", (presence) => {
      this.emit("presence_update", presence);
    });

    for (const event of ["messages.update", "message-receipt.update"]) {
      this.#conn.ev.on(event, (updates) => {
        try {
          for (const status of messageStatusesFrom(event, updates)) {
            this.emit("message_status", status);
          }
          for (const read of chatReadsFrom(event, updates, me())) {
            this.emit("chat_read", read);
          }
        } catch {
          // Receipts must never interrupt message processing.
        }
      });
    }

    this.#conn.ev.on("call", (calls) => {
      if (!Array.isArray(calls)) return;
      for (const call of calls) this.emit("call_update", call);
    });

    // Started only now, after the listeners above exist, so released events
    // always reach Home Assistant.
    const socket = this.#conn;
    this.#eventBufferFlush?.close();
    this.#eventBufferFlush = attachEventBufferFlush({
      socket,
      onFlush: () => {
        if (this.#conn === socket) this.emit("events_released");
      },
    });

    this.emit("ready");
  };

  #onDisconnected = ({ lastDisconnect } = {}) => {
    this.#pairingSession?.close();
    this.#status.connected = false;
    this.#closeSocketWatchers();
    clearInterval(this.#refreshInterval);
    clearInterval(this.#sendPresenceUpdateInterval);

    const upstreamCode = safeUpstreamCode(lastDisconnect?.error);
    const statusCode = Number.isInteger(upstreamCode) ? upstreamCode : null;
    if (statusCode === this.#baileys.DisconnectReason?.loggedOut) {
      this.#cancelPairingHandshake();
      this.#archiveStore.clear();
      this.#pollStore.clear();
      this.#clearRetryCache();
      this.#lidDelivered = undefined;
      this.#status.reconnecting = false;
      this.#status.disconnected = true;
      this.emit("logout");
      return;
    }

    this.#status.reconnecting = true;
    this.emit("disconnected", Number.isInteger(statusCode) ? statusCode : null);
    this.#scheduleReconnect();
  };

  #runUpstream = async (operation, callback) => {
    try {
      return await callback();
    } catch (error) {
      if (
        error instanceof WhatsappDisconnectedError ||
        error instanceof WhatsappProtocolError ||
        error instanceof RequestValidationError
      ) {
        throw error;
      }

      throw new WhatsappUpstreamError(operation, safeUpstreamCode(error));
    }
  };

  #lookupNumber = async (jid) => {
    const results = await this.#runUpstream("number check", () =>
      this.#conn.onWhatsApp(jid)
    );
    if (!Array.isArray(results)) {
      throw new WhatsappProtocolError();
    }
    if (results.length === 0) {
      return { jid, exists: false, lid: null };
    }
    if (results.length !== 1 || !isPlainObject(results[0])) {
      throw new WhatsappProtocolError();
    }

    const result = results[0];
    if (result.jid !== jid || typeof result.exists !== "boolean") {
      throw new WhatsappProtocolError();
    }
    if (
      result.lid !== undefined &&
      result.lid !== null &&
      (typeof result.lid !== "string" ||
        !/^[1-9]\d{4,30}@lid$/.test(result.lid))
    ) {
      throw new WhatsappProtocolError();
    }

    return {
      jid,
      exists: result.exists,
      lid: result.exists ? result.lid || null : null,
    };
  };

  checkNumber = async (to) => {
    this.#assertConnected();
    const jid = normalizePhoneJid(to);
    return this.#lookupNumber(jid);
  };

  #lookupGroup = async (jid) => {
    const metadata = await this.#runUpstream("group lookup", () =>
      this.#conn.groupMetadata(jid)
    );
    return normalizeGroupMetadata(metadata, jid);
  };

  getGroupInfo = async (to) => {
    this.#assertConnected();
    const jid = normalizeGroupJid(to);
    return this.#lookupGroup(jid);
  };

  getProfile = async (to) => {
    this.#assertConnected();
    const jid = normalizeProfileJid(to);
    const socket = this.#conn;
    const isGroup = jid.endsWith("@g.us");
    const lookup = (operation, query) =>
      this.#runUpstream(operation, () => withTimeout(query(), operation));
    const [picture, about, business] = await Promise.allSettled([
      lookup("profile picture lookup", () =>
        socket.profilePictureUrl(jid, "image", QUERY_TIMEOUT_MS)
      ),
      isGroup ? undefined : lookup("about lookup", () => socket.fetchStatus(jid)),
      isGroup
        ? undefined
        : lookup("business profile lookup", () => socket.getBusinessProfile(jid)),
    ]);

    // Hidden or missing data is null; any other failure fails the lookup.
    const value = (result) => {
      if (result.status === "fulfilled") return result.value;
      if (UNAVAILABLE_CODES.has(result.reason?.upstreamCode)) return undefined;
      throw result.reason;
    };
    const pictureUrl = value(picture);
    const aboutEntry = (value(about) || []).find((entry) =>
      isPlainObject(entry?.status)
    )?.status;
    const aboutSetAt =
      aboutEntry?.setAt instanceof Date && aboutEntry.setAt.getTime() > 0
        ? aboutEntry.setAt.toISOString()
        : null;

    return {
      jid,
      picture_url:
        typeof pictureUrl === "string" && pictureUrl.startsWith("https://")
          ? pictureUrl
          : null,
      about: optionalString(aboutEntry?.status),
      about_set_at: aboutSetAt,
      business: normalizeBusinessProfile(value(business)),
    };
  };

  /** Return the saved-contact snapshot without replaying normal sync events. */
  getContacts = async () => {
    this.#assertConnected();
    const socket = this.#conn;
    if (this.#contactsRequest?.socket !== socket) {
      const request = { socket };
      request.promise = this.#runUpstream("contact snapshot", async () => {
        try {
          return await withTimeout(
            fetchContactSnapshot(socket, this.#baileys), "Contact snapshot", SNAPSHOT_TIMEOUT_MS
          );
        } catch (error) {
          if (error instanceof ContactSnapshotError) throw new WhatsappProtocolError();
          throw error;
        }
      }).finally(() => {
        if (this.#contactsRequest === request) this.#contactsRequest = undefined;
      });
      this.#contactsRequest = request;
    }
    return this.#contactsRequest.promise;
  };

  listGroups = async () => {
    this.#assertConnected();
    const socket = this.#conn;
    const groups = await this.#runUpstream("group list", () =>
      withTimeout(socket.groupFetchAllParticipating(), "Group list")
    );
    if (!isPlainObject(groups)) throw new WhatsappProtocolError();

    const summaries = [];
    for (const [jid, metadata] of Object.entries(groups)) {
      if (!GROUP_JID_PATTERN.test(jid)) continue;
      try {
        const { participants, ...summary } = normalizeGroupMetadata(metadata, jid);
        summaries.push(summary);
      } catch {
        // One malformed group must not hide the others.
      }
    }
    return summaries.sort(
      (a, b) => a.subject.localeCompare(b.subject) || a.jid.localeCompare(b.jid)
    );
  };

  setSendPresenceUpdateInterval = async (status, recipient) => {
    clearInterval(this.#sendPresenceUpdateInterval);
    this.#sendPresenceUpdateInterval = undefined;
    if (!status) return;

    await this.sendPresenceUpdate(status, recipient);
    this.#sendPresenceUpdateInterval = setInterval(() => {
      void this.sendPresenceUpdate(status, recipient).catch((error) => {
        clearInterval(this.#sendPresenceUpdateInterval);
        this.#sendPresenceUpdateInterval = undefined;
        this.emit(
          "client_error",
          error instanceof WhatsappUpstreamError
            ? error
            : new WhatsappUpstreamError(
                "presence update",
                safeUpstreamCode(error)
              )
        );
      });
    }, 10_000);
    this.#sendPresenceUpdateInterval.unref?.();
  };

  sendMessage = async (recipient, message, options) => {
    this.#assertConnected();
    const jid = normalizeRecipientJid(recipient);

    if (!isDirectJid(requireString(recipient, "recipient", { maxLength: 128 }))) {
      const result = await this.#lookupNumber(jid);
      if (!result.exists) throw new WhatsappNumberNotFoundError();
    }

    const socket = this.#conn;
    const retryCache = this.#retryCache;
    return this.#runUpstream("message send", async () => {
      const result = await socket.sendMessage(jid, message, options);
      // Also handle sends without an upsert echo. Never repopulate a stopped client.
      if (this.#conn === socket && this.#retryCache === retryCache) {
        this.#cacheRetryMessage(result);
        this.#rememberPoll(result);
      }
      stripMessageContext(result?.message);
      return result;
    });
  };

  waitForMessage(from, callback) {
    const jid = normalizeRecipientJid(from);
    this.once("msg", (message) => {
      if (message.key.remoteJid === jid) callback(message);
    });
  }

  sendPresenceUpdate = async (type, recipient) => {
    this.#assertConnected();
    const jid =
      recipient === undefined || recipient === null
        ? undefined
        : normalizeRecipientJid(recipient);

    await this.#runUpstream("presence update", () =>
      this.#conn.sendPresenceUpdate(type, jid)
    );
  };

  presenceSubscribe = async (recipient) => {
    this.#assertConnected();
    const jid = normalizeRecipientJid(recipient);

    if (!isDirectJid(requireString(recipient, "recipient", { maxLength: 128 }))) {
      const result = await this.#lookupNumber(jid);
      if (!result.exists) throw new WhatsappNumberNotFoundError();
    }

    await this.#runUpstream("presence subscription", () =>
      this.#conn.presenceSubscribe(jid)
    );
  };

  readMessages = async (keys) => {
    this.#assertConnected();
    await this.#runUpstream("read receipt", () =>
      this.#conn.readMessages(keys)
    );
  };

  rejectCall = async (callId, from) => {
    this.#assertConnected();
    const id = normalizeCallId(callId);
    const caller = normalizeCallerJid(from);
    const socket = this.#conn;
    if (typeof socket.rejectCall !== "function") {
      throw new WhatsappProtocolError();
    }

    await this.#runUpstream("call rejection", () =>
      withTimeout(socket.rejectCall(id, caller), "Call rejection")
    );
    this.emit("call_rejected", { callId: id });
  };

  updateProfileStatus = async (status) => {
    this.#assertConnected();
    await this.#runUpstream("profile status update", () =>
      this.#conn.updateProfileStatus(status)
    );
  };
}

module.exports = {
  MessageType,
  WhatsappClient,
  WhatsappDisconnectedError,
  WhatsappError,
  WhatsappNumberNotFoundError,
  WhatsappProtocolError,
  WhatsappUpstreamError,
  isDirectJid,
  normalizeGroupMetadata,
  normalizeRecipientJid,
  safeUpstreamCode,
};
