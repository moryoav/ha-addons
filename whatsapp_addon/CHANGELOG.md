## 3.5.1

- **Important update.** Update the WhatsApp add-on to keep sending and receiving
  messages in Home Assistant. Earlier versions stop working when WhatsApp
  rejects their outdated connection version with error `405`.
- Fixed the `405` reconnect loop by fetching the current WhatsApp Web version
  before connecting with the saved pairing.

Find this app useful? Please consider
[starring the GitHub repository](https://github.com/moryoav/ha-addons).
It helps other users find it more easily.

## 3.5.0

- Aligned the app version with the integration release that adds the message
  type picker and advanced send options.

## 3.4.0

- Aligned the add-on version with the integration release that adds account
  selection to Home Assistant actions.
- Updated the integration setup instructions for Home Assistant Marketplace.

## 3.3.3

- Aligned the add-on version with the integration release that fixes the Home
  Assistant reconfigure warning.

## 3.3.2

- Aligned the add-on version with the integration release that fixes the account
  device warning.

## 3.3.1

- Changed the linked-device OS label from Ubuntu to Home Assistant for new pairings.
- Preserved canonical phone-code requests while using the custom device label.
- Added dedicated architecture caches for native Rust builds and release reruns.

## 3.3.0

- Added an Open pairing page link below the initial QR notification.
- Enabled per-account phone-number pairing in the unified Connection view,
  with one-time codes, mobile instructions, and an option to return to QR pairing.
- Preserved saved sessions and account drafts across pairing transitions,
  and cleared temporary codes after linking, disconnection, or recovery.
- Prevented stopped connection attempts from writing credentials or changing
  cache files after a session reset, and bounded version lookups during pairing.
- Recovered phone-link attempts interrupted before the signed account identity
  arrives, while preserving completed QR and phone pairings.

## 3.2.0

- Fixed slow call actions reporting premature timeouts, made failed account resets
  retryable without editing the confirmation, and associated recipient help and
  validation errors with the input for screen readers.

### Unified account workspace

- Replaced separate pairing and voice pages with one responsive account
  workspace for connections, calls, and recordings, including light and dark
  themes and visible connection states for every account.
- Added calling-account controls with an optional opening message and a
  persistent Hang up control across views, account selection, and scrolling.
- Added recording date search, playback, downloads, and expiry details while
  preserving the shared library of older recordings.
- Displayed pairing QR codes in Connection and reserved a disabled Link with
  code option for a future connection method.
- Preserved existing voice links and guarded recovery controls, including
  exact account-ID confirmation before resetting a saved session.

## 3.1.1

### Persistent incoming message inbox

- Added an opt-in app inbox that retries incoming messages after Home Assistant
  restarts, using the existing `new_whatsapp_message` event without automation changes.
- Preserved sender and message metadata, ordered replay, and stored pending messages
  privately across app restarts. Delivery waits until the integration is ready.
- Kept normal delivery immediate, reused downloaded media on retries, and recovered
  storage automatically while preserving invalid snapshots in private archives.

### Fixed

- Fixed incoming message delivery for persistent inbox accounts while Home Assistant
  is running and after restarts.
- Restored replay of pending messages saved by 3.1.0 without automation changes.

## 3.0.0

### WhatsApp voice calls

- Added incoming and outgoing WhatsApp voice calls with natural, two-way GPT-Live
  conversations and access to the selected Home Assistant OpenAI agent.
- Reused the existing Baileys login and linked device for calls and messaging,
  with calling limited to one configured account and incoming caller allowlists.
- Resolved allowed phone-number caller IDs automatically, with bounded lookups
  and recovery after temporary lookup failures.
- Added `whatsapp.make_call` and `whatsapp.hang_up` actions for automations,
  with optional per-call opening messages spoken after the recipient answers.
- Added random, fixed, or disabled opening greetings after the call connects,
  immediate hang-up after confirmed goodbyes, and configurable call limits.
- Added Opus and MLOW audio, adaptive playback buffering, and background call
  recording with protected playback and downloads. Recording is off by default
  and recordings expire after 30 days unless another retention period is selected.
- Added clear configuration labels and help for every field, including calling
  account selection, the OpenAI conversation agent, and advanced audio settings.

### Configuration and compatibility

- **Breaking:** Required authentication for protected API routes. The app now
  generates and saves its own credential, preserves existing tokens, and refreshes
  the integration through discovery. Update the app and HACS integration together.
- Enabled supplemental own-device LID sender receipts for every account and
  removed the experimental switch.
- Disabled detailed decryption tracing and removed its configuration switch,
  retaining commented hooks for future diagnostics.
- Kept voice setup optional so existing messaging-only installations and new
  account pairing continue to work without an OpenAI agent.
- Kept the existing app identity, saved sessions, messaging behavior, and pinned
  Baileys dependencies while integrating the native calling worker.

## 2.10.1

- Renamed the public add-on name from `WhatsappV2` to `WhatsApp` while keeping
  the existing installation identifiers and saved sessions.

## 2.10.0

- Added `POST /contacts` and the `get_contacts` capability for fresh saved-contact
  snapshots containing the original contact fields, names, and available LIDs.
- Applied pending contact updates and removals with Baileys MAC verification
  while leaving the active session's app-state cursor unchanged.
- Shared concurrent fetches per connection, enforced bounded requests, and
  reused lookup authentication, rate limits, and privacy-safe errors.

## 2.9.0

- Added `whatsapp_contacts_sync` with the account ID, original Baileys event
  source, and available contact records from history and contact updates.
- Preserved partial updates and contact fields, including saved names,
  profile names, LIDs, and phone identifiers, without extra lookups or a cache.
- Bounded contact-event HTTP requests to 10 seconds without delaying messages.
- Kept contact values out of app delivery logs and retained compatibility
  with the existing HACS integration.

## 2.8.0

- Added the voter's decoded choices to a WhatsApp poll vote. The vote's
  `new_whatsapp_message` event (`type: pollUpdateMessage`) includes a
  `poll_vote` object with `status`, `poll_id`, `poll_name`, and
  `selected_options`, the names of the options the voter has selected now. An
  empty list means the vote was withdrawn.
- Supported polls sent from Home Assistant, from the phone, and by other
  people, in direct chats and groups, once the add-on has received the poll on
  version 2.8.0 or newer.
- Stored the secret, question, and option names of the newest 100
  polls per account for 30 days alongside the session data, so votes are still
  decoded after a restart. Remembered polls are cleared when the session is
  reset or logged out, and the secret is never sent to Home Assistant.
- Kept events for votes on unavailable polls, with
  `poll_vote.status: error` and `poll_vote.error: unknown_poll`.
- Removed poll secrets from wrapped message events and send results while
  preserving local vote decoding and message retries.
- Reported wrapped votes as `pollUpdateMessage` for the same automation filters.
- Added a poll vote automation example and the `poll_vote` field reference.
- Kept poll-vote decoding compatible with the existing HACS integration.

## 2.7.0

- Added the `/status` API route and `get_status` capability for Home Assistant
  account devices, WhatsApp connection sensors, and Session state sensors.
- Exposed only configured account IDs and local session states through the
  existing optional API authentication. Pairing codes, phone numbers, message
  content, and session secrets are excluded.
- Kept the public health probe independent of account connection status.
- Account sensors require the 2.7.0 HACS integration.

## 2.5.0

- Added the `whatsapp_message_status` event. It fires when a message this
  account sent is delivered, read, or played, with the message ID returned by
  `whatsapp.send_message`. In groups, each member's receipt is its own event.
- Added the `whatsapp_chat_read` event. It fires when you read or play received
  messages on another device, such as the phone, so automations can dismiss
  notifications you have already seen.
- Added the `/profile` and `/groups` API routes and the `get_profile` and
  `list_groups` capabilities behind two new actions: `whatsapp.get_profile`
  returns a contact's profile picture URL, about text, and business profile, or
  a group's picture; `whatsapp.list_groups` returns every group the account
  belongs to, with its JID, name, description, and settings.
- Added an overview of every action and event to the README and knowledge base,
  and examples for unread-alert escalation, notification dismissal, profile
  lookups, and group lists.
- The new actions require the 2.5.0 HACS integration.

## 2.4.0

- Added the `whatsapp_call_log` event. It fires once for each finished call,
  in either direction, with `direction`, `result`, `isVideo`,
  `durationSeconds`, `startedAt`, `peer`, `participants`, and `groupJid`.
- Outgoing calls made from the phone come from the call history the phone
  shares after the call, usually within about 15 seconds, and include
  WhatsApp's result (`connected`, `missed`, `rejected`, `cancelled`, ...) and
  the duration.
- Incoming calls are reported when they stop ringing, as `answered`,
  `declined`, or `missed`. Their duration is `null`: WhatsApp does not tell a
  linked device when an answered call ends.
- Added missed-call and outgoing-call automation examples.
- Documented that `terminate` right after `accept` means the call stopped
  ringing on the linked device, not that it ended, and that `ringing` can fire
  once per device.
- Debug runtime summaries count delivered and failed call log events.
- No HACS integration update is needed.

## 2.3.0

- Added the `/rejectCall` API and the `reject_call` capability behind the new
  `whatsapp.reject_call` action. It declines an incoming call using the
  `callId` and `from` values of its `whatsapp_call_update` event. Requires the
  2.3.0 HACS integration.
- Example: decline direct calls at night and tell the caller you are not
  available:

  ```yaml
  - alias: Decline WhatsApp calls at night
    trigger:
      - platform: event
        event_type: whatsapp_call_update
        event_data:
          status: offer
    condition:
      - condition: time
        after: "23:00:00"
        before: "07:00:00"
      - condition: template
        value_template: >-
          {{ not trigger.event.data.isGroup
             and trigger.event.data.callId is not none
             and trigger.event.data.from is not none }}
    action:
      - action: whatsapp.reject_call
        data:
          clientId: "{{ trigger.event.data.clientId }}"
          callId: "{{ trigger.event.data.callId }}"
          from: "{{ trigger.event.data.from }}"
      - action: whatsapp.send_message
        data:
          clientId: "{{ trigger.event.data.clientId }}"
          to: "{{ trigger.event.data.from | regex_replace(':[0-9]+@', '@') }}"
          body:
            text: >-
              I'm not available right now. I'll get back to you in the morning.
    mode: queued
  ```

- With `log_level: debug`, the add-on logs WhatsApp app-state sync: the
  collection names in each `server_sync` notification, resync progress, the
  kind of each synced change, and a summary of any call-history entry shared by
  the phone, with identifiers replaced by one-way references. This shows how
  calls made from the phone reach the add-on. Nothing new is sent to Home
  Assistant yet.
- Debug runtime summaries count app-state sync notifications and call-history
  entries.

## 2.2.2

- Aligned the add-on version with the GitHub release and HACS integration.
  Add-on runtime behavior is unchanged.

## 2.2.1

- Added `chat_archived` to `whatsapp_message_sent` using the destination
  chat's cached archive state: `true`, `false`, or `null` when unknown.
  No extra network requests are made per message.
- No HACS integration update is needed.

## 2.2.0

- Added `chat_archived` to `new_whatsapp_message`: `true`, `false`, or `null`
  when the chat's archive state is unknown. Uses synchronized local state
  without extra network requests per message.
- Preserved known archive flags across add-on restarts, with separate caches
  per account and cleanup on chat deletion, logout, or session reset.
- Added archive-state documentation and an automation condition that skips
  archived and unknown chats.
- No HACS integration update is needed.

## 2.1.2

### Fix for replayed messages after a restart (issue #7)

- Fixed messages received while the add-on was offline not reaching Home
  Assistant. Baileys 6.7.23 held them until WhatsApp finished sending the whole
  backlog, and sometimes that never happened. The add-on now releases held
  events after about one second.
- This also lets `experimental_lid_sender_receipts` confirm those messages, so
  WhatsApp no longer sends them again after the next reconnect, where they
  failed and could pause the add-on.
- With `experimental_lid_sender_receipts` on, a message the add-on already
  decrypted is now answered directly if WhatsApp sends it again. It no longer
  fails, asks the phone to resend it, or counts toward the recovery pause.
- Added a log line after each connection with how many offline messages
  WhatsApp announced and sent, and a warning if WhatsApp does not finish within
  a minute. Counts only, no identifiers.
- No integration update is needed.

## 2.1.1

### Prebuilt add-on image

- The add-on now installs a prebuilt container image from
  `ghcr.io/moryoav/whatsapp-addon` instead of building the image on the
  Home Assistant host. Installs and updates are faster and no longer depend on
  a local Docker build. No runtime behavior, options, actions, or events
  changed.
- No integration update is needed.

## 2.1.0

### Group name lookup

- Added the `groupMetadata` API endpoint behind the new `get_group_info`
  capability. It accepts a group `@g.us` JID and returns the group name,
  description, owner, creation time, size, admin-only settings, community
  links, and participant identifiers with admin roles, reduced to a stable,
  validated shape. Requires integration 2.1.0 or newer for the
  `whatsapp.get_group_info` action.
- Group lookups share the existing per-client lookup rate limit with number
  checks.

## 2.0.0

### Decrypted incoming media for Home Assistant automations

Major feature release: turn received WhatsApp attachments into usable local
files for OCR, voice-to-text, document extraction, image analysis, and other
Home Assistant automation workflows.

- Added automatic downloading and decryption for incoming images, voice notes,
  audio, videos, documents, and stickers through the linked WhatsApp session.
- Added a ready-to-use file path, authenticated link, MIME type, size, original
  filename when available, and expiry to `new_whatsapp_message`. Files are
  fully decrypted and checksum-verified before the event fires.
- Added unique files for every attachment, including simultaneous messages
  and repeated filenames, with default 24-hour retention that survives restarts.
- Added configurable file-size and storage limits. A full budget rejects new
  downloads without removing unexpired files. Cleanup runs automatically,
  including while downloads are disabled.
- Added bounded downloads and deadlines, expired-media reupload requests,
  safe error events, and cleanup after interruption. Other messages continue
  while attachments download.
- Added a shared media mount with AppArmor writes limited to `/media/whatsapp`.
  The updated integration serves attachments using Home Assistant authentication.
- Added detailed setup, automation, retention, access, and troubleshooting
  guidance, plus decryption, storage, authentication, and container tests.

**Update both the add-on and HACS integration to 2.0.0 and restart Home
Assistant before enabling Download incoming media.** The feature is off by
default. Existing actions, pairing, message fields, and outgoing events remain
compatible.

## 1.4.44

- Fixed `experimental_lid_sender_receipts` doing nothing on the first connection
  after a new pairing. WhatsApp reports the account LID only at login, and the
  workaround read a copy of the account details taken before that, so it started
  working only after the first reconnect. Everything received in between was
  left pending and failed together at that reconnect, as reported in issue #7.
  It now reads the live credentials and is active from the first message.
- Installations that were not re-paired were unaffected. The option stays off by
  default, and the integration is unchanged.

## 1.4.43

- Added `experimental_lid_sender_receipts`, disabled by default, for testing
  supplemental receipts after successful own-device direct-LID decryption.
- Kept ordinary message handling, authentication, the protective recovery pause,
  Baileys 6.7.23 and the Home Assistant integration unchanged.
- Covered every decrypted payload, including edits, deletions and other control
  messages, and the fresh copy a device sends after a retry request, so neither
  stays pending for replay. Failed decryptions are never acknowledged.
- Bounded per-socket metadata and receipt work, excluded group and peer
  synchronization traffic and ambiguous originating devices, and added
  regression tests, including one against the installed Baileys receive path,
  plus opt-in validation and rollback instructions.
- This is an experimental workaround for issue #7, not a confirmed cure.

## 1.4.42

- Linked the add-on documentation to the searchable GitHub Pages knowledge base
  with current action, event, media, presence, and automation examples.
- Added examples for notification scripts, conversation history, AI-written
  notifications, and sensor charts, plus the static sticker image requirements.
- Published a documentation release with no runtime behavior changes.

## 1.4.41

- Fixed missing link previews on outgoing URL messages by including the required
  preview dependency. Previews still depend on the linked page and Baileys;
  missing or inaccessible preview images can prevent a preview from appearing.
  Only the add-on needs updating; the integration is unchanged.

## 1.4.40

- Added a bounded, in-memory cache so Baileys can retrieve original outgoing
  messages for requested retries, including messages synced from linked devices.
  Messages remain available across ordinary reconnects for up to four hours,
  subject to count and size limits. Stopping or resetting a client clears its cache.
- Expanded Decryption Diagnostics with incoming receipts, acknowledgements,
  outgoing receipt routing, and retry-cache hits and misses.
- Kept Baileys at 6.7.23 and retained the existing protective recovery pause.
  This improves retry handling but is not a confirmed fix for decryption storms.
  Only the add-on needs updating; the integration is unchanged.

## 1.4.39

- Added `whatsapp_message_sent` for outgoing messages reported by WhatsApp,
  including messages sent from the phone, other linked devices, and the add-on.
  It uses the existing message payload and dedupe checks. Only the add-on
  needs updating; the integration is unchanged.
- Documented the new event and added an automation example for logging both
  received and sent messages.

## 1.4.38

- Added an opt-in Decryption Diagnostics toggle for capturing exact WhatsApp
  message identifiers, sender and chat JIDs, timestamps, retry activity,
  decoded message structures, and raw encrypted-stanza fingerprints.
- Kept decryption diagnostics disabled by default and independent from the
  existing privacy-safe debug log level.

## 1.4.37

- Paused all WhatsApp clients after a confirmed burst of repeated libsignal
  decryption failures, while keeping the add-on healthy and its Ingress UI
  available so the container cannot enter a resource-consuming restart loop.
- Added Retry and confirmation-gated Reset and re-pair controls to the add-on
  Web UI. Retry keeps saved sessions; reset deletes only the selected client's
  local session and starts a new QR pairing flow.
- Persisted the privacy-safe recovery latch across restarts and added a Home
  Assistant notification directing the user to the recovery controls.

## 1.4.36

- Queued call updates in arrival order and retried transient Home Assistant
  Core delivery failures, including the `502` returned while Core is starting.
- Added privacy-safe call delivery logs with the lifecycle status, HTTP status,
  attempt number, and retry delay, without exposing caller or call identifiers.

## 1.4.35

- Added the `whatsapp_call_update` Home Assistant event for every Baileys call
  lifecycle status, with stable nullable fields for caller, call type, group,
  timestamp, and offline state.
- Added privacy-safe call receipt and delivery counters to debug runtime
  diagnostics while keeping raw caller and call identifiers out of add-on logs.

## 1.4.34

- Fired a privacy-safe `whatsapp_addon_health_failure` Home Assistant event
  after a previous run ends at the native health check's unhealthy threshold.
- Added a deduplicated persistent notification with the retained diagnostic
  summary in `debug` mode only. Normal `info` operation does not create this
  health notification.

## 1.4.33

- Added an `info` or `debug` log-level option. Debug mode reports
  privacy-safe runtime, API, health, reconnect, and aggregate message metrics
  without logging message content or raw account identifiers.
- Moved high-volume message receipt and ignore details from info logs to
  bounded debug logs while retaining aggregate counters.
- Preserved failed health-check diagnostics in the add-on data directory and
  replayed them after a restart so container health failures can be diagnosed
  after Supervisor replaces the unhealthy container.

## 1.4.32

- Fixed add-on startup under AppArmor by giving the trusted base-image
  bootstrap its standard file access and moving the network-facing Node bridge
  into a restricted read-only child profile with writes limited to temporary
  and persistent session data.
- Added static and real-entrypoint container smoke tests for the required
  read-and-execute access.

## 1.4.31

- Added the `/onWhatsApp` registration lookup used by
  `whatsapp.check_number`, with normalized phone JIDs, nullable LIDs,
  structured errors, and no group or arbitrary-LID claims.
- Added optional bearer-token authentication for the bridge API and secure
  token handoff through Supervisor discovery, and removed permissive CORS from
  the non-browser API.
- Added lookup rate limiting, strict client-name and phone-target validation,
  safe one-child session paths, and logs that omit lookup identifiers and
  message content.
- Reduced `/health` to a versioned service/capability contract and configured
  client count without exposing connection details.
- Retired the bundled legacy custom component, removed the read-write
  `/config` mount and AppArmor access, and stopped deleting integration files
  during shutdown or uninstall. Existing legacy files remain untouched.
- Replaced the broad AppArmor file rule with explicit read-only packaged-code
  access and writable add-on data/runtime paths.
- Made production dependency installation reproducible and ensured the runtime
  uses only the packaged Baileys 6.7.23 source instead of overlaying the older
  vendored tree.
- Switched to the pinned add-on base image directly, removed legacy
  `build.yaml`/`BUILD_FROM` packaging, and dropped the `armhf`, `armv7`, and
  `i386` platforms unsupported by Home Assistant since 2025.12.
- Replaced obsolete Supervisor watchdog and duplicate web-UI metadata with a
  native container health check and Ingress-native UI configuration.
- Added required Node tests and add-on lint/build checks to CI.
- Documented HACS migration, version skew, API authentication, lookup privacy,
  and the distinction between send acceptance and delivery.

## 1.4.29

- Fixed inbound dedupe for quoted/reply messages delivered twice during LID migration when the quoted `contextInfo.participant` or other direct-user JID context fields differ between `@lid` and `@s.whatsapp.net`.
- Kept same-id collision behavior for genuinely different stable message content.
- Added a regression test based on the observed quoted reply duplicate trace shape.

## 1.4.28

- Expanded the installation guide with numbered add-on, HACS, manual integration, and setup-flow steps.
- Added a Home Assistant HACS repository button to the add-on README.
- Replaced relative documentation links with GitHub links that work from the Home Assistant add-on page.

## 1.4.27

- Fixed the Ingress web UI route when Home Assistant opens the add-on through `/app/<slug>` and forwards the root path as `//`.
- Used the Home Assistant `X-Ingress-Path` header for web UI asset and status API links.
- Removed an internal release-process note from the user-facing add-on README.

## 1.4.26

- Added a Home Assistant Ingress web UI with session status and QR pairing display.
- Served the web UI on a dedicated ingress listener that only accepts the Supervisor ingress proxy while keeping the add-on API on the existing internal port.
- Updated add-on metadata so Home Assistant shows the Open Web UI action.

## 1.4.25

- Removed the unsupported custom `services` metadata entry so Home Assistant Supervisor accepts the add-on repository again while keeping the required `discovery` declaration.

## 1.4.24

- Declared the WhatsApp Supervisor discovery service in add-on metadata so `/discovery` registration is allowed and no longer logs a 403 warning.
- Registered HTTP routes before starting the add-on server and publishing Supervisor discovery.

## 1.4.23

- Added a custom AppArmor profile, Supervisor watchdog metadata, stable stage metadata, and current Home Assistant app map syntax.
- Rebuilt the app icon as a square PNG file to meet Home Assistant presentation requirements.
- Documented stable/no-canary availability, no-Ingress behavior, support paths, license, and security posture in the add-on docs.
- Clarified the configuration translation for WhatsApp session names.

## 1.4.22

- Added an add-on `/health` endpoint for the HACS-managed integration setup flow and diagnostics.
- Added Supervisor discovery registration so the HACS-managed integration can detect the add-on automatically without a URL prompt.
- Added Home Assistant My links to the add-on README and documented the add-on security posture.
- Improved the add-on store description and explicitly enabled AppArmor in add-on metadata.
- Stopped overwriting an existing `/config/custom_components/whatsapp` integration when HACS or a manual install already manages it.
- Moved the bundled compatibility component manifest to a runtime template so repository Hassfest validation only sees the HACS integration.
- Aligned the package license metadata with the repository Apache-2.0 license.
- Updated add-on documentation and removed the donation badge.

## 1.4.21

- Fixed inbound dedupe for media messages delivered twice during LID migration when WhatsApp keeps the same message id but changes wrapper-only media fields such as thumbnails, CDN paths, scan sidecars, or media key timestamp representation.
- Kept the collision guard for same-id messages whose stable media/content identity differs.

## 1.4.20

- Updated the runtime Baileys package pin to `@whiskeysockets/baileys@6.7.23`.
- Ensured the Docker image uses the freshly built Baileys package after copying add-on source files.
- Added receive-path diagnostics for `messages.upsert`, ignored inbound messages, and successful/failed `new_whatsapp_message` event firing without logging message bodies or full chat ids.
- Processed every Baileys message in each `messages.upsert` batch instead of only the first message.

## 1.4.19

- Updated repository metadata and documentation for the `moryoav/ha-addons` fork.
- Documented fork-only changes since the original add-on, including LID ids, inbound dedupe, send response data, read receipts, Baileys updates, and libsignal log filtering.
- Bumped the add-on version so Home Assistant can detect this documentation release.

## 1.4.18

- Suppressed known recoverable libsignal `Bad MAC` and session lifecycle console noise.
- Added compact periodic summary logging for filtered libsignal messages without stack traces, message bodies, or session objects.
- Added tests for the libsignal log filter.

## 1.4.17

- Added inbound message deduplication before firing `new_whatsapp_message` into Home Assistant.
- Deduplicates the same WhatsApp message id, direction, detected type, and normalized payload hash while ignoring `remoteJid`, which can differ between phone-number JIDs and LID JIDs.
- Logs dropped duplicate metadata and allows/logs same-key collisions when the payload differs.
- Added tests for duplicate, collision, missing id, different id, and TTL expiry behavior.

## 1.4.16

- Added support for direct `@lid` WhatsApp identifiers alongside `@s.whatsapp.net`, `@g.us`, and `@broadcast` ids.
- Kept direct JIDs from being rewritten as phone-number JIDs.

## 1.4.15

- Pinned the add-on build to `@whiskeysockets/baileys@6.7.18`.
- Cleaned up the Baileys build stage and runtime Docker image setup.

## 1.4.14

- Added service response data for `whatsapp.send_message` when called from Home Assistant with `response_variable`.
- Continued firing `whatsapp_send_message_result` for compatibility with existing automations.

## 1.4.1a - 1.4.13

- Moved active add-on metadata to the `moryoav/ha-addons` fork and the `WhatsappV2` add-on name.
- Added `whatsapp.read_messages` support to mark received messages as read.
- Added the add-on HTTP `readMessages` route and Baileys read receipt bridge.
- Updated package, Docker, and runtime setup across the fork maintenance releases.

## 1.4.1

- Fixed a QR-code bug.

## 1.4.0

- Updated the WhatsApp library.
- Changed how sessions are saved.
- Removed features such as sending buttons and lists.

## 1.3.5

- Revert [(Pull request)](https://github.com/giuseppecastaldo/ha-addons/pull/33)

## 1.3.4

- Bug fixed [(Pull request)](https://github.com/giuseppecastaldo/ha-addons/pull/33)
- Bug fixed [(Pull request)](https://github.com/giuseppecastaldo/ha-addons/pull/55)

## 1.3.3

- Added donation button.

## 1.3.2

- Fixed a bug.

## 1.3.0

- Fixed a bug.

## 1.2.4

- Fixed a bug.
- Added a patch for receiving buttons on iOS. Buttons appear to arrive only
  while the iOS app is open.

## 1.2.2

- Added the ability to always be online or offline. This could lead to not receiving notifications on other devices. (**Restart required**)
- Fixed a bug.

## 1.2.1

- Fixed missing push notifications on other devices.
- Added a presence update event.
- Added services to subscribe to presence and send presence updates.

## 1.2.0

- **Breaking:** Changed commands and events. Update automations using the
  documentation and Home Assistant Developer Tools.
- Improved performance. Re-authentication is required.
- Fixed sending locations.
- Fixed sending multiple buttons.

## 1.1.2

- Fixed a bug.
- Performance improvements.

## 1.1.1

- Migration from Home Assistant base image to Debian image

## 1.1.0

- Added support for multiple WhatsApp sessions (re-authentication required).
- Improved button visibility on Android.
- Fixed message options.
- Fixed a bug.

**NOTE:** If you have problems with the custom components being updated, follow these steps:

- Remove Whatsapp configuration in _configuration.yaml_
- Restart Home Assistant
- Add Whatsapp configuration in _configuration.yaml_
- Restart Home Assistant

## 1.0.2

- Added a message revocation event.
- Added buttons message type (view documentation) (may not work properly on some devices)
- Added a service to set the current user's status text.
- Fixed a bug.

## 1.0.1

- Initial release
