# Changelog

Notable changes to the ccmjs Chat component are documented here, newest first.

## 1.0.0

### Added

- Visitors can read chat history and see who reacted with each emoji. Signing in
  through the optional User component enables posting, reacting and reporting.
- The `comments` configuration in `resources/configs.mjs` lets you embed the
  component as a comment section below a post or task.
- Set `newestFirst` to `true` to show the newest entries first in both the chat
  and the comment section. Both show the oldest entries first by default.
- Each message has its own record. Its author can edit it, delete it or restore
  it from a private archive. A deletion notice marks its place in the conversation.
- Signed-in participants can reply to messages and comments. Replies to replies
  appear one level below the thread starter and show a clickable excerpt
  that takes readers to the specific message it answers.
- Each participant owns their reaction and report records through `_.owner` and
  can withdraw either. Reported messages display a flag and a report count.
- The component loads the default reaction emoji from `resources/content.mjs`
  via `ccm.load`. Set `emojis` to an array to use your own list.
- WebSocket updates patch the affected parts of the chat and preserve open
  drafts and keyboard focus. Server writes use `ifMatch` to detect conflicts.
- The English demo bundles User for sign-in and registration. Embedders can
  select English or German labels, customize views, icons and styles, and use
  `extensions` to respond to events emitted by the chat.
