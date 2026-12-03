const server = "https://kless.inf.h-brs.de/api/";
const chatKey = "lobby";
const commentKey = "post_1";

/** Shared demo chat with realtime updates and optional sign-in. */
export const demo = {
  data: {
    key: chatKey,
    store: [
      "ccm.store",
      {
        name: "chat",
        url: server,
        observe: { chat: chatKey, public: true },
      },
    ],
  },
  user: [
    "ccm.instance",
    "././libs/user/ccm.user-1.2.0.min.mjs",
    {
      url: server,
      registration: true,
    },
  ],
};

/** Inherit the demo's sign-in and server settings for an independent comment section.
 * In an embed, set `data.key` and `data.store.1.observe.chat` to the same post or task ID.
 * Index `1` is the settings object in the `["ccm.store", settings]` dependency.
 */
export const comments = {
  ...demo,
  data: {
    ...demo.data,
    key: commentKey,
    store: [
      "ccm.store",
      {
        ...demo.data.store[1],
        observe: { ...demo.data.store[1].observe, chat: commentKey },
      },
    ],
  },
  labels: ["ccm.load", "././resources/content.mjs#commentLabels.en"],
  css: ["ccm.load", ["././resources/styles.css", "././resources/comments.css"]],
  sendOnEnter: false,
  composerFirst: true,
};
