# ccmjs Chat

A realtime ccmjs chat component with optional sign-in. Participants can edit, delete
and restore their own messages, react with emoji, see who reacted and report a message
for review.

Jump to the [local demo](#run-the-demo-locally), [developer guide](#developer-guide),
[configuration](#configuration), [instance API and extensions](#instance-api-and-extensions)
or [changelog](CHANGELOG.md).

## Run the demo locally

1. From the `chat` directory, run `python3 -m http.server 8000`.
2. Open [the demo](http://localhost:8000/) in two browser windows and sign in to try realtime updates.

The demo uses `https://kless.inf.h-brs.de/api/` for both chat data and authentication.
Participants can register through the bundled `user` component in `libs/user`.
The entry page embeds two independent discussions using the `demo` and `comments`
presets. The chat and the comment section appear side by side when space
allows and stack on narrower screens. See [index.html](index.html) and the
[demo configuration](resources/configs.mjs).

For your own deployment, choose a server, configure the `user` component and decide
whether to enable registration. The chat API must accept the credentials issued by
the authentication backend at `user.url`. Pages served over HTTPS require an HTTPS API.

## Developer guide

| What you want to change | Where to start |
| --- | --- |
| Demo server, sign-in or discussion ID | [Demo presets](resources/configs.mjs). Both embeds in [index.html](index.html) start the same component. The `comments` preset inherits `demo` and selects a separate discussion and presentation. |
| Default settings, actions, permissions or realtime updates | [Chat component](ccm.chat.mjs). Its `config` declares dependencies. Each `Instance` owns its session, store access, visible records and DOM references. |
| Message markup, buttons or dialogs | [View factories](resources/views.mjs) and their [event bindings](#view-events). |
| Wording, reaction palette or icons | [Content](resources/content.mjs). The chat and comments share actions and emoji. Each has English and German wording. |
| Theme, layout or scrolling | [Shared stylesheet](resources/styles.css) and the [comment stylesheet](resources/comments.css), which lets the history grow with the page. |

**Follow a reaction through the code.** The emoji button's `data-action="react"`
routes a click through `app.events.action` to `app.react()`. Programmatic callers
can start at the same method. `mutate()` runs the `before-react` hook and checks
the input. `execute()` reads the participant's reaction record, applies the change
and saves it through `put()`. The instance merges the confirmed record into
`state` and calls `render()`. In another window, a store notification schedules
`refresh()`, which reads the visible records and reaches the same renderer.
`patchCard()` updates the affected message regions. The
[record reference](#reaction-record-field-reference) describes what was written.

**Dependencies and releases.** `libs/` contains versioned copies of ccmjs,
ccm-ui and User, with readable sources and licenses alongside the distributions.
Chat loads its resources through the dependencies in `config`. In component and
resource JavaScript, the release build expands the `././` prefix to a URL pinned
to the component tag. The [release workflow](.github/workflows/tag.yml) selects
the tooling version. The `@version` header in `ccm.chat.mjs` sets the chat version.

## Embedding

Visitors can read any messages the server grants them access to. With the optional
`user` component, signing in enables posting, replying, reacting and reporting. Only the
message owner can edit, delete or restore it. Without a signed-in user, both the
interface and the public JavaScript API provide read-only access.

```html
<script src="./libs/framework/ccm-29.1.0.min.js"></script>
<ccm-app component="./ccm.chat.mjs" config='
    {
      "data": {
        "key": "seminar",
        "store": ["ccm.store", {
          "name": "chat",
          "url": "https://example.org/api",
          "observe": { "chat": "seminar", "public": true }
        }]
      },
      "user": ["ccm.instance", "./libs/user/ccm.user-1.2.0.min.mjs", {
        "url": "https://example.org/api"
      }]
    }
'></ccm-app>
```

A store can hold several chats. Set `data.key` to the chat ID and use the same ID
in `observe.chat`. Each message has its own key within the chat. If you omit
`observe`, a positive `refreshInterval` enables polling.

By default the component uses a local IndexedDB store named `chat`. Tabs on the
same origin coordinate through BroadcastChannel and Web Locks. Use the local store
for previews and a server for enforcing access permissions or syncing across devices.

The demo loads ccmjs 29.1.0 and User 1.2.0 from `libs`. User loads its UI library,
views, stylesheet, icons and English labels from the release's default jsDelivr URLs.

### Comments under a post or task

Place the component below the content and load the `comments` preset. The example
uses a page in the checkout directory, such as `/chat/task_17.html`. The local
`ccm.load` paths resolve relative to that page. Release builds use absolute
resource URLs and can be embedded from other directories. Include the framework
script once per page.

```html
<script src="/chat/libs/framework/ccm-29.1.0.min.js"></script>
<article>
  <h1>Task 17</h1>
  <p>Which changes would make the course easier to navigate?</p>
</article>
<ccm-app component="/chat/ccm.chat.mjs" config='{
  "config": ["ccm.load", "/chat/resources/configs.mjs#comments"],
  "data.key": "task_17",
  "data.store.1.observe.chat": "task_17"
}'></ccm-app>
```

Use the same stable ID in both places. `data.key` selects the discussion for reads
and writes. `data.store.1.observe.chat` subscribes to its live updates. Give each
post or task its own ID, such as `post_42` or `task_17`. IDs start with a lowercase
ASCII letter and contain up to 32 lowercase letters, digits or underscores in total.
Loading the preset without overrides opens the example discussion `post_1`.

The comment box sits above the discussion. Comments appear oldest first in a list that grows with the page. Add
`"newestFirst": true` to the embed configuration to show new comments at the top. Enter inserts
a line break and **Post comment** submits the draft. The preset shares the demo's
server and sign-in configuration. Its default read access is public. For restricted
content, set the discussion's [read permissions](#data-and-permissions) to match
the containing post or task. For German, select `#commentLabels.de` for the
comment section, `#labels.de` for User and `de-DE` for `locale`.

### Replies in chat and comments

Select the reply count below a thread starter to hide or show all its replies, even while signed out.
Each thread starts expanded by default. Incoming replies update the count and respect the reader's
choice. Posting your own reply opens its thread so you can see it.

Each heading includes the number of visible, undeleted messages and replies.
Your own messages and replies show the current profile picture from your signed-in User session,
including on older posts. Other readers see your initial. The chat stores only the author's
realm, account key and display name. Changing or removing your picture updates your view.
Under each entry, readers can inspect existing reactions. Signed-in participants
can react or reply there and use **More actions** to report an entry or manage their own.

Select **Reply** below a message to open the composer at that message, then choose **Send reply**.
The composer names the recipient. **Cancel reply** lets you use your draft as a
new top-level message. Replies appear directly below the thread starter with
one level of indentation. If Alice posts a question, Bob replies and Carol
replies to Bob, both replies appear at the same level. Bob's direct reply appears
without a preview of Alice's question. Carol's reply quotes a single line from
Bob's answer, with an ellipsis if the excerpt is too long to fit. Select the
excerpt to scroll to that message and give it keyboard focus. Signed-out readers
can also use the preview. It reflects edits, shows a deletion notice while the
target is deleted, and shows the text again after restoration. If the target is
unavailable to the reader, the preview shows an unavailable notice and disables
the jump. The reply stores only the reference used to look up the excerpt.

The thread starter always appears first. `newestFirst` controls the order of
threads and the order of replies within each thread. Each person owns their
reply and can edit, delete or restore it like any other message. Deleting the
thread starter leaves its replies visible below the deletion notice.
Set `"features.replies": false` to turn off new replies.

## Data and permissions

The current ccm-server uses `_.owner` for ownership. Earlier versions used
`_.creator`. The owner is the full account identity, `realm:key`. Each record also
stores `author: { realm, key, name }`. Tokens and private profile data stay out of
chat records. The chat displays records only when the author identity matches the
protected owner field. Display names are snapshots, so the reaction details also
show each person's unique identity.

| Record type | Key | Contents | Default permissions |
| --- | --- | --- | --- |
| Message | `[chat, "message", uuid]` | Text, author, timestamps, revision and deletion status | Anyone can read. Only the author can write or delete. |
| Reactions | `[chat, "reactions", realm, userKey]` | All emoji reactions one user has added in this chat | Anyone can read. Only the user who reacted can write or delete. |
| Reports | `[chat, "reports", realm, userKey]` | All messages one user has reported in this chat | Anyone can read. Only the user who reported them can write or delete. |
| Private archive | `[chat, "archive", uuid]` | Deleted message text and a reference to the message | Only the owner can read, write or delete. |

Each participant controls their own reaction and report records. Message authors
have no permission to remove another participant's reactions or reports. A participant
can withdraw a report or remove a reaction they added. Each distinct emoji counts
once per person per message. Anyone who can read a message can select a reaction
chip to see who used that emoji. The details work with a keyboard or touchscreen.

Public records use the following permissions by default.

```js
_: {
  owner: "ccm:alice",
  access: { get: "all", set: "owner", del: "owner" }
}
```

Set `permissions.read` to `all`, `realm`, `owner` or a group such as `realm:group`.
Use `permissions.readers` to grant additional users or groups read-only access.
These settings apply when a record is created. Subsequent edits preserve its current
permissions. Private archives always use owner-only access. For a private chat,
restrict reads on all three public record types. The chat ID identifies the room
and grants no access rights.

### Message record field reference

Chat messages and comments use the same record format. Reactions, reports and
private archives each have their own records.

| Field | Type | Meaning |
| --- | --- | --- |
| `key` | Array of three strings | The ccm key `[chat, "message", id]`. The component generates the message ID when sending. Pass the full array to instance methods such as `edit` and `restore`. |
| `_id` | String (MongoDB only) | MongoDB stores the same key as one comma-separated string, such as `"lobby,message,b9d9adfd910346788c27eb40de517449"`. The adapter converts it back to `key` when reading. |
| `chat` | String | Discussion ID from `data.key`, also the first part of the message key. Reads and live subscriptions use it to select a discussion. |
| `kind` | String | Always `"message"` for a message or comment. |
| `replyTo` | String (replies only) | ID of the message the author selected, from its `key[2]` in this chat. |
| `thread` | String (replies only) | ID of the top-level message. A direct reply uses the same ID for `replyTo` and `thread`. A reply to a reply inherits its target's `thread`. Top-level messages omit both fields. |
| `public` | Boolean | Always `true` for message records, including deleted ones. The history query selects records with this flag. The server checks read permissions separately. |
| `text` | String | Current plain-text body. Deleting the message sets it to `""`. Restoring it copies the text back from the private archive. |

**Author and permissions**

| Field | Type | Meaning |
| --- | --- | --- |
| `author` | Object | Snapshot of the signed-in account when the message was sent. |
| `author.realm` | String | Authentication realm for the account, such as `"ccm"`. |
| `author.key` | String | Account identifier within that realm. |
| `author.name` | String | Display name at the time of sending. The interface shows this name beside the message. |
| `_` | Object | ccm permission settings for this record. |
| `_.owner` | String | Full account identity in `realm:key` form. The chat requires it to match `author.realm` and `author.key` before displaying the message. |
| `_.access` | Object | Server access rules for reading, writing and deleting the record. |
| `_.access.get` | String | Read policy from `permissions.read`. The default `"all"` includes signed-out readers. Other options are `"realm"`, `"owner"` and a group in `realm:group` form. |
| `_.access.set` | String | The chat sets this to `"owner"`. Editing, soft deletion and restoration all write to the message record. |
| `_.access.del` | String | The chat sets this to `"owner"`. This rule governs removing the record through `store.del(key)`. The chat's Delete button preserves the record for restoration. |
| `_.grants` | Array of objects (optional) | Additional read grants created from `permissions.readers`. Each entry names one user or one group. |
| `_.grants[].user` | String | Account identity (`realm:key`) for a user grant. |
| `_.grants[].group` | String | Group identity (`realm:group`) for a group grant. |
| `_.grants[].allow` | Array of strings | Operations granted to that user or group. The chat creates read-only grants with `["get"]`. |

**Timestamps, deletion and versioning**

The client writes timestamps as ISO 8601 strings in UTC, for example
`2026-12-02T16:25:47.232Z`.

| Field | Type | Meaning |
| --- | --- | --- |
| `createdAt` | Timestamp | When the message was sent. This determines its chronological position throughout its lifetime. |
| `updatedAt` | Timestamp | Time of the most recent send, edit, deletion or restoration of this message. Reactions and reports update their own records. |
| `editedAt` | Timestamp or `null` | Time of the most recent text edit. Starts as `null`. Deleting or restoring the message preserves this value. |
| `deleted` | Boolean | Starts as `false`. While `true`, readers see a deletion notice in the message's original position. Restoration resets it to `false`. |
| `deletedAt` | Timestamp or `null` | Time of the current soft deletion. The value is `null` on creation and after restoration. |
| `archive` | Array of three strings or `null` | While deleted, the message references its owner-only backup by the key `[chat, "archive", archiveId]`. The reference is `null` on creation and after restoration. |
| `revision` | Integer | Starts at `1` on the first successful write. Each successful edit, deletion or restoration increments it. An editor can pass the revision it opened to detect a stale draft. MongoDB's `NumberInt('4')` means revision four. |
| `mutation` | String | Unique identifier for the last write operation. If the server response is lost, the component rereads the record and compares this value with the ID it sent to check whether the write succeeded. |

### Fields shared by reaction and report records

Each account has at most one reaction record and one report record per chat.
Each record holds that person's current entries across all messages in the chat.
Both record types use the fields below, plus the key and entry fields in their
respective tables. All timestamps are client-generated UTC strings.

| Field | Type | Meaning |
| --- | --- | --- |
| `_id` | String (MongoDB only) | MongoDB's comma-separated encoding of the four-part ccm `key`. The store returns the key as an array. |
| `chat` | String | Discussion ID from `data.key`. All entries refer to messages in this discussion. |
| `public` | Boolean | Always `true`. History queries include the record when the server grants read access. |
| `author` | Object | Snapshot of the participant who reacted or reported, refreshed on each write to this record. |
| `author.realm` | String | The participant's authentication realm. |
| `author.key` | String | The participant's account key within that realm. |
| `author.name` | String | Display name at the most recent write. Reaction details use this name for all entries in the record. |
| `_` | Object | ccm permission settings for the participant's record. |
| `_.owner` | String | The participant's full identity, `realm:key`. |
| `_.access` | Object | Server access rules for the record. |
| `_.access.get` | String | Read policy from `permissions.read` at creation. Defaults to `"all"`. |
| `_.access.set` | String | Set to `"owner"` so the participant controls their own entries. |
| `_.access.del` | String | Set to `"owner"` for removal of the entire record through `store.del(key)`. |
| `_.grants` | Array of objects (optional) | Additional read grants from `permissions.readers`. Each grant names one user or one group. |
| `_.grants[].user` | String | Account identity (`realm:key`) for a user grant. |
| `_.grants[].group` | String | Group identity (`realm:group`) for a group grant. |
| `_.grants[].allow` | Array of strings | The chat grants `["get"]` to each additional reader. |
| `updatedAt` | Timestamp | Time of the most recent write to this participant's record, including a withdrawal. Creation times for individual entries are stored in `entries[].createdAt`. |
| `revision` | Integer | Starts at `1` on the first write and increments on every successful write to the record. |
| `mutation` | String | Unique ID of the most recent write operation. The component checks it when recovering from a lost write response. |

### Reaction record field reference

The following fields complete the [shared fields](#fields-shared-by-reaction-and-report-records).

| Field | Type | Meaning |
| --- | --- | --- |
| `key` | Array of four strings | `[chat, "reactions", realm, userKey]`. The last two parts identify the person who reacted. |
| `kind` | String | Always `"reactions"`. |
| `entries` | Array of objects | One entry per active message-and-emoji pair for this person. Removing the last reaction leaves an empty array in the stored record. |
| `entries[].message` | String | The target message's ID, taken from `message.key[2]`. Its full key is `[chat, "message", id]`. |
| `entries[].emoji` | String | The selected emoji, such as `"👍"`. The same person can use several distinct emoji on one message. |
| `entries[].createdAt` | Timestamp | When this emoji was set on this message. Removing and adding it again creates a fresh entry. |

### Report record field reference

The following fields complete the [shared fields](#fields-shared-by-reaction-and-report-records).

| Field | Type | Meaning |
| --- | --- | --- |
| `key` | Array of four strings | `[chat, "reports", realm, userKey]`. The last two parts identify the person who filed the reports. |
| `kind` | String | Always `"reports"`. |
| `entries` | Array of objects | One entry per message this person currently reports. Withdrawing the last report leaves an empty array in the stored record. |
| `entries[].message` | String | The reported message's ID (`message.key[2]`). The displayed count is the number of report records containing this ID in the chat. |
| `entries[].createdAt` | Timestamp | When the participant set the current report for this message. Filing it again after withdrawal creates a fresh entry. |

### Private archive record field reference

Each deletion creates a separate owner-only backup. The deleted message's
`archive` field points to that backup, and the backup's `message` field points
back to the original message.

| Field | Type | Meaning |
| --- | --- | --- |
| `key` | Array of three strings | `[chat, "archive", archiveId]`. The component generates a fresh ID for each backup. |
| `_id` | String (MongoDB only) | MongoDB's comma-separated encoding of the archive key. |
| `chat` | String | Discussion ID of the original message. Restoration checks that it matches the current chat. |
| `kind` | String | Always `"archive"`. |
| `public` | Boolean | Always `false`. The chat excludes the backup from history queries and reads it by key during restoration. |
| `author` | Object | Snapshot of the signed-in message owner who initiated the deletion. |
| `author.realm` | String | The owner's authentication realm. |
| `author.key` | String | The owner's account key within that realm. |
| `author.name` | String | The owner's display name at deletion time. |
| `_` | Object | Private ccm permission settings. The chat omits additional reader grants for archives. |
| `_.owner` | String | Full `realm:key` identity of the message owner. |
| `_.access` | Object | Owner-only server access rules for the backup. |
| `_.access.get` | String | `"owner"`. Only the owner can read the archived text. |
| `_.access.set` | String | `"owner"`. Only the owner can write the archive. |
| `_.access.del` | String | `"owner"`. Only the owner can remove the archive. |
| `message` | Array of three strings | Full original message key, `[chat, "message", id]`. Restoration verifies this reference before copying the text back. |
| `text` | String | Plain-text message body immediately before deletion. |
| `createdAt` | Timestamp | Client-generated UTC time when the backup was created during deletion. |
| `revision` | Integer | The archive has revision `0` for its lifetime. The component removes it after confirming the restore. |
| `mutation` | String | Unique ID for the archive write. The subsequent update to the public message has its own mutation ID. |

### Four records for one message

Alice posts “Meet at the library at 10.” in the `lobby` chat. Bob reacts with 👍,
Carol reports the message, and Alice then deletes it. The four examples show the
stored records immediately after deletion, using ccm keys and the default permissions.

**Message.** The public record keeps its original key and points to Alice's
private archive. Readers see a deletion notice because `deleted` is `true`.

```json
{
  "key": ["lobby", "message", "b9d9adfd910346788c27eb40de517449"],
  "chat": "lobby",
  "kind": "message",
  "public": true,
  "author": { "realm": "ccm", "key": "alice", "name": "Alice" },
  "_": {
    "owner": "ccm:alice",
    "access": { "get": "all", "set": "owner", "del": "owner" }
  },
  "text": "",
  "createdAt": "2026-12-02T09:00:00.000Z",
  "updatedAt": "2026-12-02T09:08:00.000Z",
  "editedAt": null,
  "deletedAt": "2026-12-02T09:08:00.000Z",
  "deleted": true,
  "archive": ["lobby", "archive", "ae7120cfa98143efb7099218c05262da"],
  "revision": 2,
  "mutation": "33d8d5982bd04cac84d9e3f7b14e653c"
}
```

**Reaction.** Bob owns the record. Within `lobby`, the `message` field of his
👍 entry identifies Alice's message by the third part of its key.

```json
{
  "key": ["lobby", "reactions", "ccm", "bob"],
  "chat": "lobby",
  "kind": "reactions",
  "public": true,
  "author": { "realm": "ccm", "key": "bob", "name": "Bob" },
  "_": {
    "owner": "ccm:bob",
    "access": { "get": "all", "set": "owner", "del": "owner" }
  },
  "entries": [
    { "message": "b9d9adfd910346788c27eb40de517449", "emoji": "👍", "createdAt": "2026-12-02T09:03:00.000Z" }
  ],
  "updatedAt": "2026-12-02T09:03:00.000Z",
  "revision": 1,
  "mutation": "492e258b68ea43dcae4ec267e1cb2d82"
}
```

**Report.** Carol's entry refers to the same message ID. Her record identifies
her as the person who filed the report and records when she filed it.

```json
{
  "key": ["lobby", "reports", "ccm", "carol"],
  "chat": "lobby",
  "kind": "reports",
  "public": true,
  "author": { "realm": "ccm", "key": "carol", "name": "Carol" },
  "_": {
    "owner": "ccm:carol",
    "access": { "get": "all", "set": "owner", "del": "owner" }
  },
  "entries": [
    { "message": "b9d9adfd910346788c27eb40de517449", "createdAt": "2026-12-02T09:05:00.000Z" }
  ],
  "updatedAt": "2026-12-02T09:05:00.000Z",
  "revision": 1,
  "mutation": "982bfd1ce3824bec92f76e5ded484b38"
}
```

**Private archive.** Its `key` matches the message's `archive` field, and its
`message` field contains the full key of the public record. Only Alice can
read the saved text and restore it to the message.

```json
{
  "key": ["lobby", "archive", "ae7120cfa98143efb7099218c05262da"],
  "chat": "lobby",
  "kind": "archive",
  "public": false,
  "author": { "realm": "ccm", "key": "alice", "name": "Alice" },
  "_": {
    "owner": "ccm:alice",
    "access": { "get": "owner", "set": "owner", "del": "owner" }
  },
  "message": ["lobby", "message", "b9d9adfd910346788c27eb40de517449"],
  "text": "Meet at the library at 10.",
  "createdAt": "2026-12-02T09:08:00.000Z",
  "revision": 0,
  "mutation": "76485415067245219378ebd36c715cf2"
}
```

#### The same message after restoration

At 09:12 UTC, Alice restores the message. The chat copies the archived text back
into the public record at its original key. The restore writes revision 3 with
a new mutation ID. The original creation time keeps the message in its place in
the conversation.

```json
{
  "key": ["lobby", "message", "b9d9adfd910346788c27eb40de517449"],
  "chat": "lobby",
  "kind": "message",
  "public": true,
  "author": { "realm": "ccm", "key": "alice", "name": "Alice" },
  "_": {
    "owner": "ccm:alice",
    "access": { "get": "all", "set": "owner", "del": "owner" }
  },
  "text": "Meet at the library at 10.",
  "createdAt": "2026-12-02T09:00:00.000Z",
  "updatedAt": "2026-12-02T09:12:00.000Z",
  "editedAt": null,
  "deletedAt": null,
  "deleted": false,
  "archive": null,
  "revision": 3,
  "mutation": "c1beac5ba6744b9aa23ffc70a68f0fc7"
}
```

- **Alice's archive** is deleted automatically once the store confirms revision 3.
- **Bob's reaction** still refers to the same message ID. Readers see `👍 1`
  again and can select it to see Bob's name.
- **Carol's report** still refers to that ID in her own record. The restored
  message displays the report flag again with a count of one.

#### Bob replies to Alice and Carol replies to Bob

After Alice restores “Meet at the library at 10.”, Bob replies directly to her
message. Both `replyTo` and `thread` contain Alice's message ID (`key[2]`).

```json
{
  "key": ["lobby", "message", "b40cb1eaf634462d9ce883dacb3243fb"],
  "chat": "lobby",
  "kind": "message",
  "public": true,
  "author": { "realm": "ccm", "key": "bob", "name": "Bob" },
  "_": {
    "owner": "ccm:bob",
    "access": { "get": "all", "set": "owner", "del": "owner" }
  },
  "text": "Which entrance should we use?",
  "replyTo": "b9d9adfd910346788c27eb40de517449",
  "thread": "b9d9adfd910346788c27eb40de517449",
  "createdAt": "2026-12-02T09:15:00.000Z",
  "updatedAt": "2026-12-02T09:15:00.000Z",
  "editedAt": null,
  "deletedAt": null,
  "deleted": false,
  "archive": null,
  "revision": 1,
  "mutation": "c0bad18e08e04f58b3b258223cbbda13"
}
```

Carol selects **Reply** on Bob's question. Her `replyTo` contains Bob's
message ID, and her `thread` contains Alice's message ID. The chat can show
“Reply to Bob” and place Carol's answer at the same indentation as Bob's.

```json
{
  "key": ["lobby", "message", "ca57128611874d9f9af7d0bc6c1d7804"],
  "chat": "lobby",
  "kind": "message",
  "public": true,
  "author": { "realm": "ccm", "key": "carol", "name": "Carol" },
  "_": {
    "owner": "ccm:carol",
    "access": { "get": "all", "set": "owner", "del": "owner" }
  },
  "text": "Use the entrance facing the park.",
  "replyTo": "b40cb1eaf634462d9ce883dacb3243fb",
  "thread": "b9d9adfd910346788c27eb40de517449",
  "createdAt": "2026-12-02T09:16:00.000Z",
  "updatedAt": "2026-12-02T09:16:00.000Z",
  "editedAt": null,
  "deletedAt": null,
  "deleted": false,
  "archive": null,
  "revision": 1,
  "mutation": "d919e6a845724f12aa0777e5330e177d"
}
```

#### Alice deletes and restores the thread starter again

At 09:20 UTC, Alice deletes her library message a second time. At 09:22 UTC,
she restores it. Readers see the following three messages in the same order
throughout, with Bob's and Carol's replies indented one level below Alice.

| Message | 09:20 · Thread starter deleted | 09:22 · Thread starter restored |
| --- | --- | --- |
| Alice’s thread starter | This message was deleted. | Meet at the library at 10. |
| Bob’s reply to Alice | Which entrance should we use? | Which entrance should we use? |
| Carol’s reply to Bob | Use the entrance facing the park. | Use the entrance facing the park. |

Alice's message keeps its key through both writes. Revision 4 points to a fresh
private archive. Revision 5 restores the text and clears the archive reference.
After the store confirms the restore, the component deletes that archive.

Bob and Carol each own a separate message record. Both records stay at revision
1 with their original text and timestamps. Bob's `replyTo` points to Alice's
message and Carol's `replyTo` points to Bob's. Both `thread` fields keep Alice's
message ID, so the replies stay together even while readers see the deletion notice.

#### Bob deletes and restores his reply to Alice

At 09:25 UTC, Bob deletes his question about the library entrance. At 09:27 UTC,
he restores it. Both replies appear one level below Alice's message throughout.

| Message | 09:25 · Bob’s reply deleted | 09:27 · Bob’s reply restored |
| --- | --- | --- |
| Alice’s thread starter | Meet at the library at 10. | Meet at the library at 10. |
| Bob’s reply to Alice | This message was deleted. | Which entrance should we use? |
| Carol’s reply to Bob | Use the entrance facing the park. | Use the entrance facing the park. |

At 09:25 Carol's preview shows the deletion notice. At 09:27 it shows
“Which entrance should we use?” again. Selecting
either version takes the reader to Bob's reply. Her `replyTo` identifies Bob's
record, which keeps its key and author through deletion (revision 2) and restoration (revision 3). Her
`thread` still identifies Alice's message. Carol's own record stays at revision 1
with its original text and timestamps.

### Deleting and restoring messages

ccm read permissions apply to the entire record. If the original text were kept
in a field such as `deletedText`, anyone who could read the message could retrieve
that field directly from the store. A separate, owner-only archive lets the
author recover the text while the public record keeps its place in the history
and its key for reactions and reports.

When the owner deletes a message, the component first saves its text in a private
archive. Once that write succeeds, it clears the public text and sets `deleted: true`.
Readers see the author, timestamp and a deletion notice. The owner also sees the
restore action when enabled. Direct reads of the public record return an empty
message body. Anyone who previously read the message may still have a copy.

Restoring a message reads its referenced archive. If the archive is missing, the
message stays deleted and the interface shows an error. Reactions and reports stay
in their owners' records and reappear when the message is restored.

The component deletes the private archive only after confirming that the restored
message was saved. If the write response is lost, it checks the saved message's
mutation ID first. If archive cleanup fails, the restore still succeeds and the
component emits an `error` event with `operation: "archive-cleanup"` and the
archive key in `event.archive`. The owner can retry with `store.del(archiveKey)`.
A failed deletion can also leave an unreferenced backup. Keep any archive still
referenced by a deleted message so the owner can restore it.

### Reporting messages

When a participant confirms a report, the message shows an amber flag and a report
count. The flag tells readers that someone has requested a review. Participants can
withdraw their own reports. Reports identify the reporting account and are visible
to the same readers as the chat. The component has no hidden moderator role or
automatic content removal. External moderation tools can listen for the `report` event.

## Realtime updates and concurrent writes

The component batches WebSocket notifications briefly, then reads the current
records. It also reads again when a subscription reconnects. An optional periodic
refresh catches missed events and permission changes. Switching accounts clears
the previous account's data from the view before loading the new session's history.

Each message key identifies an existing `<article>`. The component tracks changes
to its text, metadata, report flag, reactions and actions separately. An incoming
reaction updates the relevant chips and any open reaction details. Other messages,
extension slots, the composer, the User component and open editors keep their DOM
nodes. Drafts and scroll position survive updates. The chat scrolls to the latest
message when the reader is already near it or sends a message. Readers elsewhere
in the history can use the **New messages** button to jump to the latest entry.

Server writes use `set(..., undefined, { ifMatch })`. If two sessions for the same
account change reactions or reports concurrently, the component retries against
the latest record. A conflicting edit, deletion or restoration shows an error so
the owner can review the newer message. The server must support conditional writes
and run a single process per database for this guarantee to hold.

## Configuration

The demo uses the English language pack (`#labels.en`) for both Chat and User and
formats timestamps with `en-US`. For a German embed, select `#labels.de` in each
component's labels dependency and set the chat's `locale` to `de-DE`. To override
individual chat labels, pass an object such as `labels: { send: "Post" }`. Missing
labels use their English defaults. The full defaults are in [ccm.chat.mjs](ccm.chat.mjs).

| Property | Description |
| --- | --- |
| `data.store`, `data.key` | `ccm.store` dependency and chat ID |
| `user`, `showUser` | Optional authentication component and whether to display its interface |
| `title`, `subtitle`, `labels` | Headings, interface text, accessible names and error messages |
| `locale`, `dateFormat` | Locale and timestamp formatting options |
| `maxLength`, `sendOnEnter` | Maximum message length and whether Enter sends. Shift+Enter inserts a line break. |
| `composerFirst` | Place the top-level composer above the history. Defaults to `false` in chat and `true` in the comments preset. |
| `replyPreviewLength` | Maximum number of Unicode code points in a reply excerpt before the ellipsis. Defaults to `96`. |
| `features` | Enable or disable `replies`, `edit`, `delete`, `restore`, `reactions` and `reports` individually |
| `emojis` | Reaction palette loaded from `resources/content.mjs#emojis`. Supply an array to replace it. Existing reactions remain visible when the list changes. |
| `permissions` | Read access for newly created public records |
| `refreshInterval`, `refreshDelay` | Periodic refresh interval and delay for batching live notifications, in milliseconds |
| `conflictRetries` | Maximum number of write attempts for concurrent changes to reactions or reports |
| `newestFirst` | Display new entries at the top in chat or comments. Defaults to `false`. |
| `repliesCollapsed` | Initially hide replies beneath each thread starter. Defaults to `false`. |
| `scrollThreshold` | Distance in pixels from the latest end of the history at which the chat follows new entries |
| `icons` | Default icons from `resources/content.mjs#icons`. Override individual icons with trusted SVG. |
| `ui` | Bundled `ccm-ui` library for HTML templates, loaded through `ccm.load` |
| `views` | DOM factories loaded from `resources/views.mjs` through `ccm.load`. Overrides must provide the same signatures and DOM references. |
| `css` | Component stylesheet, loaded from `resources/styles.css` through `ccm.load` by default |
| `styles` | Custom CSS text applied after the stylesheet |
| `theme` | Override individual ccmjs theme values for this chat or comment section. For example, `theme: { accent: "#6045a0", "accent-hover": "#49327f", radius: "12px" }`. |
| `extensions` | Ordered asynchronous extensions, which can also be loaded through `ccm.load` |

Message content is rendered as plain text in DOM text nodes. Custom CSS, SVG icons
and JavaScript extensions are trusted configuration supplied by the operator.

The toolbar and chat dialogs use the ccmjs tile logo. Set `theme.logo` to a CSS
image such as `url("/assets/logo.svg")` to replace it. The stylesheet also accepts
`background`, `surface`, `text`, `muted`, `border`, `positive`, `highlight`,
`danger` and `font` as theme keys. Both presets adapt to the width of their embed.

### View events

Chat views use `data-on-*` attributes to connect DOM events to handlers in
`app.events`. For example, `data-on-submit="submitMessage"` binds the composer to
the send handler. The instance calls `app.ui.bind(element, app)` on newly created
view elements. Existing elements keep their bindings across realtime updates.

When overriding `main(app)` or `message(app, message)`, start from the bundled
factory. The return value includes the root node (`shell` or `element`) and
named references to its children. The default factories use `data-ref` to
collect those references. The instance retains them for later updates, so
preserve the returned names when changing the markup. To append content to a
message, use the `slot` from `render-message`. The component updates the
surrounding message without replacing the slot.

Custom button views receive the action name as the third argument to
`button(app, label, action, iconName, className)`. Set it as `data-action` alongside
`data-on-click="action"`. On click, `app.events.action` reads the current action
from the button. For message actions, it reads the message ID from the surrounding
card's `data-key`. The same report button can switch between `report` and `unreport`.

Dialog actions apply to the message selected when the dialog opened. The `save`
action reads the draft from the dialog's `textarea`. The `react` action reads the
emoji from the button's `data-emoji`.

## Instance API and extensions

| Method | Effect |
| --- | --- |
| `start()`, `refresh()` | Start the chat or refresh it from the store, respectively |
| `send(text)` | Create a message |
| `reply(key, text)` | Reply to a visible, undeleted message using its full key. Returns the new message record. |
| `edit(key, text, revision?)` | Edit your own message. Pass the revision seen when the editor opened to detect a conflicting edit. |
| `delete(key, revision?)`, `restore(key)` | Delete or restore your own message |
| `react(key, emoji, active?)` | Add or remove your reaction. Omit `active` to toggle it. |
| `report(key, active = true)` | Report a message or pass `false` to withdraw your report |
| `getValue()` | Return a copy of `{ messages, reactions, reports }`. Private archives are excluded. |
| `getReactions(key)` | Return `[{ emoji, users: [{ realm, key, name }] }]` |
| `showReactions(key)` | Open the list of people who reacted, grouped by emoji |
| `emit(type, detail?)` | Send an event with `{ app, type, ...detail }` to extensions and subscribers |
| `subscribe(listener)` | Register a listener and return an unsubscribe function |
| `destroy()` | Remove listeners and timers and close the instance's own store subscription |

Mutation methods return a promise that resolves to the saved record, or to `null`
if a hook cancels the operation. Errors reject the promise. Lifecycle events are
`init`, `ready`, `before-start`, `mount`, `start`, `refresh`, `user`, `connection`
and `destroy`.

Before writing, the component emits `before-send`, `before-reply`, `before-edit`, `before-delete`,
`before-restore`, `before-react` or `before-report` with `{ input, user, cancel }`.
Extensions can change `input` or set `cancel = true`. The component then checks
the current session, permissions and input before committing the change. A
successful write emits `send`, `reply`, `edit`, `delete`, `restore`, `react` or `report`
with `{ record, input, user }`. The write still succeeds if a post-commit listener
throws an error.

The `render-message` event carries `{ message, element, slot, changed }`. Its
`changed` array lists the affected regions (`reply`, `meta`, `body`, `report`, `reactions`,
`actions`). The `render` event carries `{ changed, removed, dom }`, where `changed`
contains DOM elements and `removed` contains serialized record keys. Both events
fire only for changes to the message DOM. Opening the reaction details emits
`reaction-details`. The `error` event carries `{ error, operation }`.

```js
extensions: [
  async event => {
    if (event.type === "before-send") event.input.text = event.input.text.trim();
    if (event.type === "render-message" && !event.slot.firstChild) {
      const extra = document.createElement("small");
      extra.textContent = "Additional information";
      event.slot.append(extra);
    }
  },
  ["ccm.load", "https://example.org/chat-extensions.mjs#moderation"]
]
```

After `mount`, extensions can add their own elements to `app.dom.top` and
`app.dom.bottom`, or use the per-message `slot` from `render-message`.
Other stable references on `app.dom` include `history`, `composer`, `textarea`,
`user` and `dialog`. The chat rejects a second mutation while one is in progress,
including a mutation started by a hook that the first operation is awaiting.
