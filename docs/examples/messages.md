# Messages and media

In the automation editor, choose **Message type** in `whatsapp.send_message`.
Each pair shows the editor's `data.message` format and the supported legacy
`data.body` format. Use one format per action. Choose **Custom YAML** to paste
a raw body in the editor.
See [recipients and number lookup](recipients.md) for target formats.

For file examples, replace `https://files.example.com/...` with a URL the
add-on can download. The URL must return the file itself. A path on the Home
Assistant host is not automatically a path inside the add-on container.

## Send a text message

**Editor-generated YAML** (`data.message`)

```yaml
action: whatsapp.send_message
data:
  clientId: default
  to: 12025550123@s.whatsapp.net
  message:
    active_choice: Text
    Text: Hi from Home Assistant
```

**Legacy YAML** (`data.body`)

```yaml
action: whatsapp.send_message
data:
  clientId: default
  to: 12025550123@s.whatsapp.net
  body:
    text: Hi from Home Assistant
```

## Capture the sent message id

**Editor-generated YAML** (`data.message`)

```yaml
- action: whatsapp.send_message
  response_variable: whatsapp_result
  data:
    clientId: default
    to: 12025550123@s.whatsapp.net
    message:
      active_choice: Text
      Text: This call stores the sent WhatsApp message id.
```

**Legacy YAML** (`data.body`)

```yaml
- action: whatsapp.send_message
  response_variable: whatsapp_result
  data:
    clientId: default
    to: 12025550123@s.whatsapp.net
    body:
      text: This call stores the sent WhatsApp message id.
```

The response includes `client_id`, `to`, `body`, `sent_message`, and
`message_id`. The integration also
fires `whatsapp_send_message_result` after a message is sent. Success means the
linked client accepted the send operation; it does not guarantee delivery,
receipt, or that the recipient read the message.

See [the send-result event example](../reference/events.md#capture-a-send-result-event)
to collect results in a separate event listener.

## Send an image

**Editor-generated YAML** (`data.message`)

```yaml
action: whatsapp.send_message
data:
  clientId: default
  to: 12025550123@s.whatsapp.net
  message:
    active_choice: Image
    Image:
      url: "https://dummyimage.com/600x400/000/fff.png"
      caption: Simple text
```

**Legacy YAML** (`data.body`)

```yaml
action: whatsapp.send_message
data:
  clientId: default
  to: 12025550123@s.whatsapp.net
  body:
    image:
      url: "https://dummyimage.com/600x400/000/fff.png"
    caption: Simple text
```

## Send a voice message

**Editor-generated YAML** (`data.message`)

```yaml
action: whatsapp.send_message
data:
  clientId: default
  to: 12025550123@s.whatsapp.net
  message:
    active_choice: Audio
    Audio:
      url: "https://github.com/moryoav/ha-addons/blob/main/whatsapp_addon/examples/hello_world.mp3?raw=true"
      ptt: true # Send audio as a voice
```

**Legacy YAML** (`data.body`)

```yaml
action: whatsapp.send_message
data:
  clientId: default
  to: 12025550123@s.whatsapp.net
  body:
    audio:
      url: "https://github.com/moryoav/ha-addons/blob/main/whatsapp_addon/examples/hello_world.mp3?raw=true"
    ptt: true # Send audio as a voice
```

## Send a location

**Editor-generated YAML** (`data.message`)

```yaml
action: whatsapp.send_message
data:
  clientId: default
  to: 12025550123@s.whatsapp.net
  message:
    active_choice: Location
    Location:
      latitude: 24.121231
      longitude: 55.1121221
```

**Legacy YAML** (`data.body`)

```yaml
action: whatsapp.send_message
data:
  clientId: default
  to: 12025550123@s.whatsapp.net
  body:
    location:
      degreesLatitude: 24.121231
      degreesLongitude: 55.1121221
```

## Send a sticker

Prepare the image before sending a static sticker. It must meet all four
requirements:

- **Format:** WebP (`.webp`).
- **Dimensions:** exactly 512 x 512 pixels.
- **Background:** transparent.
- **File size:** less than 100 KB.

Image generation, resizing, background removal, and conversion to WebP happen
before the send action.

**Editor-generated YAML** (`data.message`)

```yaml
action: whatsapp.send_message
data:
  clientId: default
  to: 120363000000000000@g.us
  message:
    active_choice: Sticker
    Sticker:
      url: "https://files.example.com/ready.webp"
```

**Legacy YAML** (`data.body`)

```yaml
action: whatsapp.send_message
data:
  clientId: default
  to: 120363000000000000@g.us
  body:
    sticker:
      url: "https://files.example.com/ready.webp"
```

When another script prepares the file and returns its URL in response data,
the `url` field can use a template such as `"{{ sticker_result.url }}"`.
That helper script is separate from this integration; `whatsapp.send_message`
does not generate stickers.

## Send a document

**Editor-generated YAML** (`data.message`)

```yaml
action: whatsapp.send_message
data:
  clientId: default
  to: 12025550123@s.whatsapp.net
  message:
    active_choice: Document
    Document:
      url: "https://files.example.com/report.pdf"
      file_name: report.pdf
      mimetype: application/pdf
      caption: "Here is the report."
```

**Legacy YAML** (`data.body`)

```yaml
action: whatsapp.send_message
data:
  clientId: default
  to: 12025550123@s.whatsapp.net
  body:
    document:
      url: "https://files.example.com/report.pdf"
    fileName: report.pdf
    mimetype: application/pdf
    caption: "Here is the report."
```

The editor uses `file_name` inside `Document`. In the legacy format,
`fileName`, `mimetype`, and `caption` are alongside `document` in `body`.
Use a MIME type that matches the actual file. A document export or download
from another application must finish before this action runs.

## Send a video

**Editor-generated YAML** (`data.message`)

```yaml
action: whatsapp.send_message
data:
  clientId: default
  to: 12025550123@s.whatsapp.net
  message:
    active_choice: Video
    Video:
      url: "https://files.example.com/clip.mp4"
      caption: "Here is the clip."
```

**Legacy YAML** (`data.body`)

```yaml
action: whatsapp.send_message
data:
  clientId: default
  to: 12025550123@s.whatsapp.net
  body:
    video:
      url: "https://files.example.com/clip.mp4"
    caption: "Here is the clip."
```

This sends an already prepared video. Downloading, converting, or splitting a
video into clips requires a separate tool. When that tool returns a list of
URLs, a Home Assistant `repeat.for_each` can send one video per URL.

## Create a poll

This three-option poll lets the recipient select multiple options.

**Editor-generated YAML** (`data.message`)

```yaml
action: whatsapp.send_message
data:
  clientId: default
  to: 120363000000000000@g.us
  message:
    active_choice: Poll
    Poll:
      name: Which report would you like?
      values:
        - Daily report
        - Weekly report
        - Monthly report
```

**Legacy YAML** (`data.body`)

```yaml
action: whatsapp.send_message
data:
  clientId: default
  to: 120363000000000000@g.us
  body:
    poll:
      name: Which report would you like?
      values:
        - Daily report
        - Weekly report
        - Monthly report
```

Both formats can build `values` from JSON stored in a text helper with
`values: "{{ states('input_text.report_choices') | from_json }}"`.
That helper must contain a valid JSON array of strings.

A vote arrives in `new_whatsapp_message` with a `message.pollUpdateMessage`
object whose `pollCreationMessageKey.id` matches the sent poll's message ID.

### Limit a poll to one answer

Set `selectableCount: 1` inside `data.body.poll` to let each voter select
only one option.

```yaml
action: whatsapp.send_message
data:
  clientId: default
  to: 120363000000000000@g.us
  body:
    poll:
      name: Send the weekly report?
      values:
        - "Yes"
        - "No"
      selectableCount: 1
```

In the visual editor, choose **Custom YAML** as the message type and paste
only the `poll:` block, including `selectableCount`. Set the account and
recipient in the action's other fields.

## React to a poll vote

The event for a vote also carries a `poll_vote`
object with the names of the options the voter has selected. This automation
answers when someone picks the weekly report in the poll above.

**Editor-generated YAML** (`data.message`)

```yaml
- alias: Send the report chosen in the WhatsApp poll
  triggers:
    - trigger: event
      event_type: new_whatsapp_message
      event_data:
        clientId: default
        type: pollUpdateMessage
  conditions:
    - condition: template
      value_template: >-
        {% set vote = trigger.event.data.get('poll_vote', {}) %}
        {{ vote.get('status') == 'ready'
           and vote.poll_name == 'Which report would you like?'
           and 'Weekly report' in vote.selected_options }}
  actions:
    - action: whatsapp.send_message
      data:
        clientId: default
        to: "{{ trigger.event.data.key.remoteJid }}"
        message:
          active_choice: Text
          Text: Here is the weekly report.
  mode: queued
```

**Legacy YAML** (`data.body`)

```yaml
- alias: Send the report chosen in the WhatsApp poll
  triggers:
    - trigger: event
      event_type: new_whatsapp_message
      event_data:
        clientId: default
        type: pollUpdateMessage
  conditions:
    - condition: template
      value_template: >-
        {% set vote = trigger.event.data.get('poll_vote', {}) %}
        {{ vote.get('status') == 'ready'
           and vote.poll_name == 'Which report would you like?'
           and 'Weekly report' in vote.selected_options }}
  actions:
    - action: whatsapp.send_message
      data:
        clientId: default
        to: "{{ trigger.event.data.key.remoteJid }}"
        body:
          text: Here is the weekly report.
  mode: queued
```

`selected_options` is the voter's complete current selection, in the poll's own
order. Every change of mind fires a new event with the full list, and an empty
list means the vote was withdrawn. In a group, `key.participant` identifies the
voter.

To follow one specific poll instead of every poll with the same question,
compare `poll_vote.poll_id` with the `message_id` that `whatsapp.send_message`
returned for the poll. The add-on does not keep vote totals; count them in the
automation if you need them. Polls are remembered for 30 days; see
[Poll votes](../reference/events.md#poll-votes) for the fields, limits, and
error codes.

## React to an incoming message

```yaml
- alias: React to message
  description: ""
  trigger:
    - platform: event
      event_type: new_whatsapp_message
  condition: []
  action:
    - action: whatsapp.send_message
      data:
        clientId: "{{ trigger.event.data.clientId }}"
        to: "{{ trigger.event.data.key.remoteJid }}"
        body:
          react:
            text: "👍🏻" # Use an empty string to remove the reaction
            key: "{{ trigger.event.data.key }}"
  mode: single
```

## React to a message sent earlier

Capture the send response so a later action can react to the original
notification. Use the full `sent_message.key`, including any extra fields.

```yaml
- action: whatsapp.send_message
  data:
    clientId: default
    to: 120363000000000000@g.us
    body:
      text: "The task has started."
  response_variable: start_message
- delay: "00:00:05"
- action: whatsapp.send_message
  data:
    clientId: default
    to: "{{ start_message.sent_message.key.remoteJid }}"
    body:
      react:
        text: "\u2705"
        key: "{{ start_message.sent_message.key }}"
```

The delay stands in for your task. The YAML escape `\u2705` is a check-mark
emoji. Use an empty reaction text to remove it. The same client session must
perform both sends. See [saving a message key](scripts.md#save-a-message-key-for-another-run)
when the completion action belongs to another automation run.

## Edit a sent text message

Use the original `sent_message.key` to update a notification after a task
finishes.

```yaml
- action: whatsapp.send_message
  data:
    clientId: default
    to: 999000111222333@lid
    body:
      text: "The task is running."
  response_variable: task_message
- delay: "00:00:05"
- action: whatsapp.send_message
  data:
    clientId: default
    to: "{{ task_message.sent_message.key.remoteJid }}"
    body:
      text: "The task has finished."
      edit: "{{ task_message.sent_message.key }}"
```

Replace the delay with your task. Use the same client session and the original
key, including `id`, `remoteJid`, and `fromMe`. Editing is subject to WhatsApp's
editing window and message eligibility; this example edits a text message
sent by the linked account. An accepted action is not proof that the recipient
has received the edit.

## Delete a sent message

This sends a new temporary notification, then requests its deletion for
everyone. Use it only when removal is the intended behavior:

```yaml
- action: whatsapp.send_message
  data:
    clientId: default
    to: 999000111222333@lid
    body:
      text: "Temporary test notification."
  response_variable: temporary_message
- delay: "00:00:10"
- action: whatsapp.send_message
  data:
    clientId: default
    to: "{{ temporary_message.sent_message.key.remoteJid }}"
    body:
      delete: "{{ temporary_message.sent_message.key }}"
```

`body.delete` is a full message key, not just an ID. WhatsApp applies its own
deletion limits, and recipients may already have seen the message. For a later
automation run, use the [saved-key pattern](scripts.md#save-a-message-key-for-another-run).
Keep the original key when chaining edits, reactions, or deletion; a response
to an edit/delete operation identifies that protocol operation.

Use `whatsapp.send_message` for both edit and delete payloads.

## Reply to a notification with a sticker

In the editor, open **Advanced send options** and enable **Quote the incoming
WhatsApp message**. For a reply to a previous send, replace the preset template
with the earlier action's `sent_message` response.

Quoting uses the full `sent_message` object. A reaction uses its `key`.

**Editor-generated YAML** (`data.message`)

```yaml
- action: whatsapp.send_message
  data:
    clientId: default
    to: 120363000000000000@g.us
    message:
      active_choice: Text
      Text: "The task is complete."
  response_variable: completed_message
- action: whatsapp.send_message
  data:
    clientId: default
    to: "{{ completed_message.sent_message.key.remoteJid }}"
    message:
      active_choice: Sticker
      Sticker:
        url: "https://files.example.com/ready.webp"
    reply_to: "{{ completed_message.sent_message }}"
```

**Legacy YAML** (`data.body`)

```yaml
- action: whatsapp.send_message
  data:
    clientId: default
    to: 120363000000000000@g.us
    body:
      text: "The task is complete."
  response_variable: completed_message
- action: whatsapp.send_message
  data:
    clientId: default
    to: "{{ completed_message.sent_message.key.remoteJid }}"
    body:
      sticker:
        url: "https://files.example.com/ready.webp"
    options:
      quoted: "{{ completed_message.sent_message }}"
```

For a text follow-up, choose **Text** and keep the quote template. In the
legacy example, use `body.text` and keep `options.quoted`.

## Build the message body with a template

Use a template to set the text from another action. This example uses a
simple variable as the source.

**Editor-generated YAML** (`data.message`)

```yaml
- variables:
    reply_text: "The task is complete."
- action: whatsapp.send_message
  data:
    clientId: default
    to: 12025550123@s.whatsapp.net
    message:
      active_choice: Text
      Text: "{{ reply_text | string | trim }}"
```

**Legacy YAML** (`data.body`)

```yaml
- variables:
    reply_text: "The task is complete."
- action: whatsapp.send_message
  data:
    clientId: default
    to: 12025550123@s.whatsapp.net
    body: '{{ {"text": reply_text | string | trim} }}'
```

The legacy `body` template returns an object. Converting the inner text to a
string also handles content that Home Assistant interpreted as a number.
See [Home Assistant action templates](https://www.home-assistant.io/docs/scripts/perform-actions/#use-templates-to-determine-the-attributes).
