const server = "https://kless.inf.h-brs.de/api/";
const chat = "lobby";

/** Shared demo chat with realtime updates and optional sign-in. */
export const demo = {
  locale: "en-US",
  labels: ["ccm.load", "././resources/content.mjs#labels.en"],
  data: {
    key: chat,
    store: ["ccm.store", {
      name: "chat",
      url: server,
      observe: { chat, public: true },
    }],
  },
  user: ["ccm.instance", "././libs/user/ccm.user-1.2.0.min.mjs", {
    url: server,
    registration: true,
    ui: ["ccm.load", "././libs/ccm-ui/ccm-ui-1.0.0.min.mjs"],
    views: ["ccm.load", "././libs/user/resources/views.mjs"],
    css: ["ccm.load", "././libs/user/resources/styles.css"],
    icons: ["ccm.load", "././libs/user/resources/content.mjs#icons"],
    labels: ["ccm.load", "././libs/user/resources/content.mjs#labels.en"],
  }],
};
