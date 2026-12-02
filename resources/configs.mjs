const server = "https://kless.inf.h-brs.de/api/";
const root = import.meta.url.startsWith("blob:") ? "././" : new URL("../", import.meta.url).href;
const chatKey = "lobby";
const commentKey = "post_1";

/** Shared demo chat with realtime updates and optional sign-in. */
export const demo = {
  data: {
    key: chatKey,
    store: ["ccm.store", {
      name: "chat",
      url: server,
      observe: { chat: chatKey, public: true },
    }],
  },
  user: ["ccm.instance", root + "libs/user/ccm.user-1.2.0.min.mjs", {
    url: server,
    registration: true,
    ui: ["ccm.load", root + "libs/ccm-ui/ccm-ui-1.0.0.min.mjs"],
    views: ["ccm.load", root + "libs/user/resources/views.mjs"],
    css: ["ccm.load", root + "libs/user/resources/styles.css"],
    icons: ["ccm.load", root + "libs/user/resources/content.mjs#icons"],
    labels: ["ccm.load", root + "libs/user/resources/content.mjs#labels.en"],
  }],
};

/** Flat comment section. Set both data.key and the store's observe.chat to the post or task key. */
export const comments = {
  ...demo,
  data: {
    ...demo.data,
    key: commentKey,
    store: ["ccm.store", {
      ...demo.data.store[1],
      observe: { ...demo.data.store[1].observe, chat: commentKey },
    }],
  },
  labels: ["ccm.load", root + "resources/content.mjs#commentLabels.en"],
  css: ["ccm.load", [root + "resources/styles.css", root + "resources/comments.css"]],
  sendOnEnter: false,
};
