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

/** Comment section. Set both `data.key` and the store's `observe.chat` to the post or task key. */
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
};
