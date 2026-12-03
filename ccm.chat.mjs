/**
 * Realtime chat with individually owned messages, reactions and reports.
 *
 * @author André Kless <andre.kless@web.de>
 * @copyright 2026 André Kless
 * @license MIT
 * @version 1.0.0
 */
export const component = {
  name: "chat",
  ccm: "././libs/framework/ccm-29.1.0.min.js",
  config: {
    /** Store and chat identifier. Use the same key for all participants.
     * Local IndexedDB by default; local stores do NOT enforce permissions.
     * Live example: `store: ["ccm.store", { name: "chat", url: "https://example.org/api",
     *   observe: { chat: "lobby", public: true } }]`. Requires ccm-server with `ifMatch` support.
     */
    data: { store: ["ccm.store", { name: "chat" }], key: "lobby" },

    /** Optional user component. Without a logged-in user all mutation APIs reject.
     * The demo configures the authentication server and enables registration.
     */
    // user: ["ccm.instance", "././libs/user/ccm.user-1.2.0.min.mjs"],

    /** Mount the optional user's UI; `false` allows an ancestor to render the same session. */
    showUser: true,
    /** Optional heading overrides. By default both come from the selected labels. */
    title: null,
    subtitle: null,
    locale: "en-US",
    /** `Intl.DateTimeFormat options`. The full date is always available through the time tooltip. */
    dateFormat: { hour: "2-digit", minute: "2-digit" },
    /** Length in UTF-16 code units, also enforced by the public mutation API. */
    maxLength: 4000,
    /** Maximum number of Unicode code points quoted from the message identified by `replyTo`. */
    replyPreviewLength: 96,
    /** Enter sends; Shift+Enter inserts a line break. Setting `false` requires the send button. */
    sendOnEnter: true,
    /** Place the top-level composer above the history. Enabled in the comments preset. */
    composerFirst: false,
    /** Enable individual actions; ownership and authentication still apply. */
    features: { replies: true, edit: true, delete: true, restore: true, reactions: true, reports: true },
    /** Offered emoji; existing reactions remain visible even if the palette changes. */
    emojis: ["ccm.load", "././resources/content.mjs#emojis"],
    /** Read policy for newly created public records. Writes/deletes always remain owner-only.
     * Use `all` for anonymous readers, `realm`, `owner`, or a `realm:group` reference.
     * Optional read-only grants: `[{ user: "ccm:alice" }]` or `[{ group: "ccm:team" }]`.
     * Archives ignore these settings and are always private. Existing records retain their rights.
     */
    permissions: { read: "all", readers: [] },
    /** Safety reconciliation, also recovers missed events, revoked access and reconnects; `0` disables it. */
    refreshInterval: 30000,
    /** Coalesce WebSocket bursts before reading current datasets. */
    refreshDelay: 40,
    /** Maximum attempts for conditional updates of reaction/report aggregates. */
    conflictRetries: 4,
    /** Display the newest message or comment at the top. By default new entries appear at the bottom. */
    newestFirst: false,
    /** Start threads with their replies hidden. Each reader can toggle individual threads locally. */
    repliesCollapsed: false,
    /** Follow new messages while near the newest entry, or after sending your own message. */
    scrollThreshold: 100,
    /** Template helpers used by the chat views to create new DOM elements. */
    ui: ["ccm.load", "././libs/ccm-ui/ccm-ui-1.0.0.min.mjs"],
    /** DOM factories for the shell, messages and dialogs. Individual factories may be overridden. */
    views: ["ccm.load", "././resources/views.mjs"],
    /** Chat stylesheet loaded into the instance through `ccm.load`. */
    css: ["ccm.load", "././resources/styles.css"],
    /** Optional trusted CSS text applied after the configured stylesheet. */
    styles: "",
    /** CSS theme overrides for the chat and comments. Keys match `--chat-*` without the prefix,
     * e.g. `{ accent: "#6045a0", "accent-hover": "#49327f", radius: "12px", logo: "url(/logo.svg)" }`.
     */
    theme: {},
    /** Inline SVG overrides (trusted configuration), including `more` for the secondary actions disclosure. */
    icons: ["ccm.load", "././resources/content.mjs#icons"],
    /** Ordered async functions receiving `{ app, type, ...detail }`.
     * May also be `["ccm.load", "https://example.org/extensions.mjs#myExtension"]`.
     * `before-*` hooks can mutate `event.input` or set `event.cancel = true`. See README for all events.
     */
    extensions: [],
    /** English by default. Select `#labels.de` for German or supply individual text overrides. */
    labels: ["ccm.load", "././resources/content.mjs#labels.en"],
  },
  /** @constructor */
  Instance: function () {
    // Async work can outlive the account or data it started with. Writes capture `session`,
    // reads capture `generation`, and DOM updates capture `renderVersion` before awaiting hooks.
    let store,
      source,
      mounted = false,
      destroyed = false,
      session = 0,
      generation = 0;
    let state = [],
      refreshing,
      pendingRefresh = false,
      refreshTimer,
      debounceTimer,
      unsubscribe,
      renderVersion = 0;
    let shell, list, composer, textarea, sendButton, hint, status, connection, counter, empty, newer, dialog;
    let replyTarget = null, replyContext, replyLabel, composerHome, count;
    let dialogState = null,
      dialogTrigger = null,
      dialogSignature = "",
      userSlot,
      broadcast;
    const cards = new Map(),
      cleanup = [],
      listeners = new Set();
    const life = new AbortController();
    this.gui = { busy: false, stale: false, connection: "local", draft: "" };
    /** Stable extension slots and nodes, available after mount; changed nodes arrive in render events. */
    this.dom = {};

    const clone = (value) => structuredClone(value);
    const keyOf = (key) => JSON.stringify(key);
    const focusedElement = () => this.element?.getRootNode().activeElement || globalThis.document?.activeElement;
    const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    const issue = (code) => Object.assign(new Error(this.labels[code] || code), { code });
    const now = () => new Date().toISOString();
    const uuid = () =>
      globalThis.crypto
        .randomUUID()
        .replaceAll("-", "")
        .replace(/^[0-9]/, "a");
    const validPart = (value) => typeof value === "string" && /^[a-z][a-z0-9_]{0,31}$/.test(value);
    const ownerOf = (actor) => `${actor.realm}:${actor.key}`;
    // User owns the blob URL and revokes it on replacement or logout. Keep it in the view only.
    let displayedPicture = null;
    const viewerPicture = () => {
      const user = this.user?.getSessionOwner?.() ?? this.user;
      if (!user?.isLoggedIn()) return null;
      const identity = user.getState();
      if (identity?.provider === "ccm" && user.gui?.hasPicture && user.gui.picture?.startsWith("blob:"))
        return user.gui.picture;
      return typeof identity?.picture === "string" && identity.picture.startsWith("https://") ? identity.picture : null;
    };
    const actor = () => {
      if (!this.user?.isLoggedIn()) return null;
      const value = this.user.getState();
      if (!value || !validPart(value.realm) || !validPart(value.key)) throw issue("sessionChanged");
      return { realm: value.realm, key: value.key, name: String(value.user || value.name || value.key) };
    };
    const isOwner = (record, person = actor()) => Boolean(person && record?._?.owner === ownerOf(person));
    const assertSession = (version, person) => {
      if (destroyed || version !== session || !actor() || ownerOf(actor()) !== ownerOf(person))
        throw issue("sessionChanged");
    };

    /**
     * Call configured extensions in order, then notify subscribers. Each handler receives the same mutable event.
     * @param {string} type - Event name, such as `before-send`.
     * @param {Record<string, any>} [detail={}] - Fields to include alongside `app` and `type`.
     * @returns {Promise<ChatEvent>} The event with any changes made by the handlers. An exception rejects the promise.
     */
    this.emit = async (type, detail = {}) => {
      const event = { ...detail, app: this, type };
      for (const extension of [].concat(this.extensions || [])) if (extension) await extension(event);
      for (const listener of [...listeners]) await listener(event);
      return event;
    };
    /**
     * Register a listener for all events emitted by this instance.
     * @param {(event: ChatEvent) => (void | Promise<void>)} listener - Synchronous or asynchronous event handler.
     * @returns {() => boolean} Unsubscribe function. It returns `true` when it removes the listener.
     */
    this.subscribe = (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    };
    // An observer exception after commit must never make a successful write look like a failed write.
    const notify = async (type, detail = {}) => {
      try {
        await this.emit(type, detail);
      } catch (error) {
        console.error("[ccm.chat]", type, error);
        announce(this.labels.extensionFailed, true);
      }
    };
    const fail = async (error, operation) => {
      if (destroyed) return;
      announce(error.code ? error.message : this.labels[operation === "refresh" ? "loadFailed" : "saveFailed"], true);
      await notify("error", { error, operation });
    };

    /**
     * Initialize a ccm instance by resolving view defaults and validating its configuration.
     * @returns {Promise<void>} Resolves after the `init` hooks finish.
     */
    this.init = async () => {
      const factories = [
        "main",
        "message",
        "icon",
        "button",
        "dialogHeading",
        "editor",
        "confirmation",
        "reactionDetails",
        "reactionGroup",
        "reactionUser",
      ];
      if (factories.some((name) => this.views?.[name] === undefined))
        this.views = { ...(await this.ccm.load(component.config.views[1])), ...this.views };
      for (const name of factories)
        if (typeof this.views[name] !== "function") throw new Error(`views.${name} must be a function.`);
      const [labels, icons] = await this.ccm.load(component.config.labels[1], component.config.icons[1]);
      this.labels = { ...labels, ...this.labels };
      this.icons = { ...icons, ...this.icons };
      this.title ??= this.labels.title;
      this.subtitle ??= this.labels.subtitle;
      for (const name of ["features", "permissions", "dateFormat"])
        this[name] = { ...component.config[name], ...this[name] };
      store = this.data?.store;
      source = store?.source?.() || {};
      if (!store?.get || !store?.set || !validPart(this.data?.key))
        throw new Error("data needs a store and valid key.");
      if (
        !Number.isInteger(this.maxLength) ||
        this.maxLength < 1 ||
        !Number.isInteger(this.conflictRetries) ||
        this.conflictRetries < 1
      )
        throw new Error("maxLength and conflictRetries must be positive integers.");
      if (
        ![this.refreshInterval, this.refreshDelay, this.scrollThreshold].every(
          (value) => Number.isFinite(value) && value >= 0,
        )
      )
        throw new Error("Refresh intervals and scrollThreshold must be non-negative.");
      if (
        !Array.isArray(this.emojis) ||
        this.emojis.some((emoji) => typeof emoji !== "string" || !emoji || emoji.length > 32)
      )
        throw new Error("emojis must contain non-empty strings of at most 32 code units.");
      if (
        this.user &&
        !["getState", "isLoggedIn", "getToken", "start"].every((name) => typeof this.user[name] === "function")
      )
        throw new Error("A compatible user component is required.");
      new Intl.DateTimeFormat(this.locale, this.dateFormat);
      if (!Number.isInteger(this.replyPreviewLength) || this.replyPreviewLength < 1)
        throw new Error("replyPreviewLength must be a positive integer.");
      permissions({ realm: "ccm", key: "validation" });
      await this.emit("init");
    };

    /**
     * Connect store and user notifications during the ccm ready phase. `destroy()` removes these handlers.
     * @returns {Promise<void>} Resolves after the `ready` hooks finish.
     */
    this.ready = async () => {
      this.gui.connection = source.url
        ? store.observe
          ? store.getConnectionState?.() || "connecting"
          : "polling"
        : "local";
      const callbacks = {
        onchange: () => scheduleRefresh(),
        onconnectionchange: (value) => {
          if (destroyed) return;
          this.gui.connection = value;
          renderConnection();
          void notify("connection", { connection: value });
          // Subscription acknowledgement closes the gap between initial read and observation.
          if (value === "connected") scheduleRefresh();
        },
        onerror: (error) => {
          this.gui.connection = "disconnected";
          renderConnection();
          void fail(error, "refresh");
        },
      };
      for (const [name, handler] of Object.entries(callbacks)) {
        const previous = store[name];
        const wrapper = async (value) => {
          handler(value);
          // A ccm store can use its parent's `start` as its default change handler.
          // The scheduled refresh above already handles that update. Preserve other custom callbacks.
          if (previous && !(name === "onchange" && previous === store.parent?.start)) await previous(value);
        };
        store[name] = wrapper;
        cleanup.push(() => {
          if (store[name] === wrapper) store[name] = previous;
        });
      }
      if (this.user?.subscribe) {
        const listener = (type) => userChanged(type);
        const subscription = this.user.subscribe(listener);
        unsubscribe = typeof subscription === "function" ? subscription : () => subscription?.delete?.(listener);
      } else if (this.user) {
        const listener = ({ type }) => userChanged(type);
        this.user.extensions = [].concat(this.user.extensions || [], listener);
        unsubscribe = () => {
          this.user.extensions = this.user.extensions.filter((item) => item !== listener);
        };
      }
      await this.emit("ready");
    };

    const userChanged = (type) => {
      // Private uploads finish loading after login and User emits `render` when its picture changes.
      if (type === "render") {
        if (mounted && !destroyed && viewerPicture() !== displayedPicture) return render();
        return;
      }
      if (destroyed || !["login", "logout", "register", "deleteAccount"].includes(type)) return;
      session++;
      generation++;
      this.gui.draft = "";
      replyTarget = null;
      if (textarea) textarea.value = "";
      closeDialog();
      // Remove previously authorized data immediately; even a failed anonymous refresh must not retain it.
      state = [];
      if (source.url && store.observe) {
        store.close?.();
        store.connect?.();
      }
      void render();
      scheduleRefresh();
      void notify("user", { user: actor() });
    };

    /**
     * Mount views and the optional sign-in UI on the first start. Later calls refresh the same shell.
     * @returns {Promise<void>} Resolves after the history refresh and the `start` notification.
     */
    this.start = async () => {
      if (destroyed) throw issue("unavailable");
      await this.emit("before-start");
      if (!mounted) {
        mount();
        mounted = true;
        for (const event of ["focus", "online"])
          window.addEventListener(event, scheduleRefresh, { signal: life.signal });
        document.addEventListener(
          "visibilitychange",
          () => {
            if (!document.hidden) scheduleRefresh();
          },
          { signal: life.signal },
        );
        if (this.refreshInterval)
          refreshTimer = setInterval(() => {
            if (!document.hidden) scheduleRefresh();
          }, this.refreshInterval);
        if (source.name && !source.url && globalThis.BroadcastChannel) {
          broadcast = new BroadcastChannel(`ccm-chat:${source.name}:${this.data.key}`);
          broadcast.onmessage = scheduleRefresh;
        }
        if (this.user && this.showUser) {
          userSlot.append(this.user.host);
          // Optional autoLogin must not block the anonymous history.
          Promise.resolve(this.user.start()).catch((error) => {
            if (error.name !== "AbortError") void fail(error, "user");
          });
        }
        await notify("mount", { dom: this.dom });
      }
      await this.refresh();
      await notify("start");
    };

    const scheduleRefresh = () => {
      if (destroyed) return;
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        void this.refresh().catch(() => {});
      }, this.refreshDelay);
    };

    /**
     * Read the current discussion and update its keyed message cards. Concurrent reads share the pending refresh.
     * @returns {Promise<void>} Resolves after the read, or immediately if destroyed or deferred by an active write.
     */
    this.refresh = async () => {
      if (destroyed) return;
      if (this.gui.busy) {
        pendingRefresh = true;
        return;
      }
      if (refreshing) {
        pendingRefresh = true;
        return refreshing;
      }
      if (source.url && store.observe && store.getConnectionState?.() === "disconnected") store.connect?.();
      const version = ++generation;
      refreshing = (async () => {
        try {
          const records = await store.get({ chat: this.data.key, public: true });
          if (destroyed || version !== generation) return;
          if (!Array.isArray(records)) throw issue("invalidData");
          // Unprotected/forged legacy records cannot impersonate owners in the UI.
          state = records.filter(validRecord);
          this.gui.stale = false;
          await render();
          await notify("refresh", { value: this.getValue() });
        } catch (error) {
          if (destroyed || version !== generation) return;
          this.gui.stale = true;
          await fail(error, "refresh");
          throw error;
        } finally {
          refreshing = null;
          if (pendingRefresh && !this.gui.busy) {
            pendingRefresh = false;
            scheduleRefresh();
          }
        }
      })();
      return refreshing;
    };

    /**
     * Copy the public records currently visible to this instance. Messages are ordered oldest first.
     * @returns {{messages: MessageRecord[], reactions: ReactionRecord[], reports: ReportRecord[]}} Detached snapshot.
     */
    this.getValue = () => ({
      messages: clone(messages()),
      reactions: clone(state.filter((r) => r.kind === "reactions")),
      reports: clone(state.filter((r) => r.kind === "reports")),
    });
    // Keep `getValue().messages` chronological. Thread grouping and `newestFirst` belong to `render()`.
    const messages = () =>
      state
        .filter((r) => r.kind === "message")
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || keyOf(a.key).localeCompare(keyOf(b.key)));
    const recordKey = (kind, person) => [this.data.key, kind, person.realm, person.key];
    const validRecord = (record) => {
      if (
        !record ||
        record.chat !== this.data.key ||
        record.public !== true ||
        !record.author ||
        !validPart(record.author.realm) ||
        !validPart(record.author.key) ||
        record._?.owner !== ownerOf(record.author) ||
        typeof record.author.name !== "string"
      )
        return false;
      if (record.kind === "message")
        return (
          Array.isArray(record.key) &&
          record.key.length === 3 &&
          record.key[0] === this.data.key &&
          record.key[1] === "message" &&
          validPart(record.key[2]) &&
          ((record.replyTo === undefined && record.thread === undefined) ||
            (validPart(record.replyTo) && validPart(record.thread) &&
              record.replyTo !== record.key[2] && record.thread !== record.key[2])) &&
          typeof record.text === "string" &&
          Number.isFinite(Date.parse(record.createdAt)) &&
          typeof record.deleted === "boolean" &&
          Number.isInteger(record.revision)
        );
      if (!["reactions", "reports"].includes(record.kind) || !equal(record.key, recordKey(record.kind, record.author)))
        return false;
      return (
        Array.isArray(record.entries) &&
        record.entries.every(
          (entry) =>
            typeof entry.message === "string" &&
            (record.kind !== "reactions" ||
              (typeof entry.emoji === "string" && entry.emoji.length > 0 && entry.emoji.length <= 32)),
        )
      );
    };
    const permissions = (person, privateRecord = false) => {
      const read = privateRecord ? "owner" : this.permissions.read;
      if (typeof read !== "string" || !/^(all|realm|owner|[a-z][a-z0-9_]{0,31}:[a-z][a-z0-9_]{0,31})$/.test(read))
        throw new Error("permissions.read must be all, realm, owner or realm:group.");
      const result = { owner: ownerOf(person), access: { get: read, set: "owner", del: "owner" } };
      if (!privateRecord && this.permissions.readers?.length)
        result.grants = this.permissions.readers.map((reader) => {
          if (
            !reader ||
            Boolean(reader.user) === Boolean(reader.group) ||
            !/^[a-z][a-z0-9_]{0,31}:[a-z][a-z0-9_]{0,31}$/.test(reader.user || reader.group)
          )
            throw new Error("Invalid permissions.readers entry.");
          return { ...(reader.user ? { user: reader.user } : { group: reader.group }), allow: ["get"] };
        });
      return result;
    };
    const newRecord = (kind, key, person, privateRecord = false) => ({
      key,
      chat: this.data.key,
      kind,
      public: !privateRecord,
      author: clone(person),
      _: permissions(person, privateRecord),
      revision: 0,
    });

    /**
     * Post a top-level message as the signed-in user.
     * @param {string} text - Plain text containing at least one non-whitespace character, within `maxLength`.
     * @returns {Promise<MessageRecord|null>} The saved message, or `null` if a hook cancels the send.
     */
    this.send = (text) => mutate("send", { text });
    /**
     * Reply as the signed-in user. Replies to replies inherit the target's thread starter.
     * @param {MessageKey} key - Full key of the visible, undeleted message being answered.
     * @param {string} text - Reply body, subject to the same validation as `send()`.
     * @returns {Promise<MessageRecord|null>} The new reply, or `null` if a hook cancels the reply.
     */
    this.reply = (key, text) => mutate("reply", { key, text });
    /**
     * Replace the text of a message owned by the signed-in user.
     * @param {MessageKey} key - Full key of the message to edit.
     * @param {string} text - Replacement body, subject to the same validation as `send()`.
     * @param {number} [revision] - Revision seen when editing began. A mismatch rejects the write.
     * @returns {Promise<MessageRecord|null>} The updated message, or `null` if a hook cancels the edit.
     */
    this.edit = (key, text, revision) => mutate("edit", { key, text, revision });
    /**
     * Archive the owner's message text and mark the public message as deleted.
     * @param {MessageKey} key - Full key of the message to delete.
     * @param {number} [revision] - Expected message revision. A mismatch rejects the deletion.
     * @returns {Promise<MessageRecord|null>} The saved deletion marker, or `null` if a hook cancels deletion.
     */
    this.delete = (key, revision) => mutate("delete", { key, revision });
    /**
     * Restore the owner's deleted message from its private archive.
     * @param {MessageKey} key - Full key of the deleted public message.
     * @returns {Promise<MessageRecord|null>} The restored message, or `null` if a hook cancels restoration.
     */
    this.restore = (key) => mutate("restore", { key });
    /**
     * Update the signed-in user's reaction to an undeleted message.
     * @param {MessageKey} key - Full key of the target message.
     * @param {string} emoji - One entry from the configured `emojis` array.
     * @param {boolean} [active] - Use `true` to add, `false` to remove, or omit to toggle.
     * @returns {Promise<ReactionRecord|null>} The user's saved reaction record for this chat, or `null` on cancellation.
     */
    this.react = (key, emoji, active) => mutate("react", { key, emoji, active });
    /**
     * File or withdraw the signed-in user's report for an undeleted message.
     * @param {MessageKey} key - Full key of the target message.
     * @param {boolean} [active=true] - Use `true` to report or `false` to withdraw.
     * @returns {Promise<ReportRecord|null>} The user's saved report record for this chat, or `null` on cancellation.
     */
    this.report = (key, active = true) => mutate("report", { key, active });

    const validateText = (text) => {
      if (typeof text !== "string" || !text.trim() || text.length > this.maxLength) throw issue("invalidText");
      return text.trim();
    };
    const requireMessage = (record, key) => {
      if (!validRecord(record) || record.kind !== "message" || !equal(record.key, key)) throw issue("unavailable");
      return record;
    };
    // A dedicated write accessor pins authentication to the actor who initiated the command.
    const writer = async (person, version) => {
      if (!source.url) return store;
      const check = () => assertSession(version, person);
      return this.ccm.store({
        ...source,
        user: {
          isLoggedIn: () => {
            check();
            return this.user.isLoggedIn();
          },
          getToken: () => {
            check();
            return this.user.getToken();
          },
          login: async () => {
            check();
            await this.user.login();
            check();
          },
          logout: () => {
            check();
            return this.user.logout();
          },
        },
      });
    };
    /** For server writes, `ifMatch` compares the complete previous record. A `null` baseline requests creation. */
    const put = async (target, next, before, person, version) => {
      assertSession(version, person);
      const saved = await target.set(next, undefined, source.url ? { ifMatch: before } : undefined);
      if (!saved || !equal(saved.key, next.key) || saved.mutation !== next.mutation) throw issue("saveFailed");
      return saved;
    };

    /** Shared path for UI and API commands. A cancelled hook resolves to `null`. A successful
     * command returns a detached copy of the saved record and schedules a fresh history read.
     */
    const mutate = async (type, input) => {
      if (this.gui.busy) throw issue("busy");
      const person = actor(),
        version = session;
      if (!person) throw issue("signIn");
      if (destroyed) throw issue("unavailable");
      const feature = { reply: "replies", react: "reactions", report: "reports" }[type] || type;
      if (type !== "send" && !this.features[feature]) throw issue("disabled");
      this.gui.busy = true;
      generation++;
      updateComposer();
      let committed = false;
      try {
        const event = await this.emit(`before-${type}`, { input: clone(input), user: clone(person), cancel: false });
        if (event.cancel) return null;
        input = event.input;
        assertSession(version, person);
        if (["send", "reply", "edit"].includes(type)) input.text = validateText(input.text);
        if (type === "react" && !this.emojis.includes(input.emoji)) throw issue("invalidEmoji");
        const target = await writer(person, version);
        const mutation = uuid();
        const work = () => execute(target, type, input, person, version, mutation);
        const saved =
          !source.url && source.name
            ? await (globalThis.navigator?.locks
                ? navigator.locks.request(`ccm-chat:${source.name}:${this.data.key}`, work)
                : Promise.reject(new Error("Local multi-tab writes require the Web Locks API.")))
            : await work();
        committed = true;
        if (!destroyed && version === session) {
          if (saved) state = [...state.filter((record) => !equal(record.key, saved.key)), saved];
          if (type === "reply") {
            const root = cards.get(keyOf([this.data.key, "message", saved.thread]));
            if (root) root.repliesCollapsed = false;
          }
          await render(type === "send");
          announce(this.labels.saved);
          await notify(type, { record: clone(saved), input: clone(input), user: clone(person) });
          broadcast?.postMessage({ changed: true });
        }
        return clone(saved);
      } catch (error) {
        if (!committed) await fail(error, type);
        throw error;
      } finally {
        this.gui.busy = false;
        updateComposer();
        pendingRefresh = false;
        scheduleRefresh();
      }
    };

    const execute = async (target, type, input, person, version, mutation) => {
      const timestamp = now();
      const sendKey = [this.data.key, "message", uuid()];
      // Resolve a toggle once. A retry applies that intention to the latest entries from the store.
      let chosenActive = input.active;
      for (let attempt = 0; attempt < this.conflictRetries; attempt++) {
        assertSession(version, person);
        let before, next;
        if (type === "send" || type === "reply") {
          before = null;
          next = {
            ...newRecord("message", sendKey, person),
            text: input.text,
            createdAt: timestamp,
            updatedAt: timestamp,
            editedAt: null,
            deletedAt: null,
            deleted: false,
            archive: null,
          };
          if (type === "reply") {
            const parent = requireMessage(await target.get(input.key), input.key);
            if (parent.deleted) throw issue("unavailable");
            next.replyTo = parent.key[2];
            next.thread = parent.thread ?? parent.key[2];
          }
        } else {
          const message = requireMessage(await target.get(input.key), input.key);
          assertSession(version, person);
          if (["edit", "delete", "restore"].includes(type)) {
            if (!isOwner(message, person)) throw issue("forbidden");
            if (input.revision !== undefined && input.revision !== message.revision) throw issue("conflict");
            if ((type === "restore") !== message.deleted) throw issue("unavailable");
            before = message;
            next = clone(message);
            if (type === "edit") {
              next.text = input.text;
              next.editedAt = timestamp;
            }
            if (type === "delete") {
              // A unique owner-only backup prevents concurrent deletes from overwriting each other's restore text.
              const archiveKey = [this.data.key, "archive", uuid()];
              const archive = {
                ...newRecord("archive", archiveKey, person, true),
                message: clone(message.key),
                text: message.text,
                createdAt: timestamp,
                mutation: uuid(),
              };
              await put(target, archive, null, person, version);
              next.text = "";
              next.deleted = true;
              next.deletedAt = timestamp;
              next.archive = archiveKey;
            }
            if (type === "restore") {
              if (!Array.isArray(message.archive) || message.archive.length !== 3 ||
                message.archive[0] !== this.data.key || message.archive[1] !== "archive" || !validPart(message.archive[2]))
                throw issue("archiveMissing");
              const archive = await target.get(message.archive);
              if (
                !archive ||
                archive.kind !== "archive" ||
                archive.public !== false ||
                !isOwner(archive, person) ||
                archive.chat !== this.data.key ||
                !equal(archive.message, message.key) ||
                typeof archive.text !== "string"
              )
                throw issue("archiveMissing");
              next.text = archive.text;
              next.deleted = false;
              next.deletedAt = null;
              next.archive = null;
            }
          } else {
            if (message.deleted) throw issue("unavailable");
            const kind = type === "react" ? "reactions" : "reports";
            const key = recordKey(kind, person);
            before = await target.get(key);
            if (before && (!validRecord(before) || !isOwner(before, person))) throw issue("invalidData");
            next = before ? clone(before) : { ...newRecord(kind, key, person), entries: [] };
            const id = message.key[2];
            const matches = (entry) => entry.message === id && (type !== "react" || entry.emoji === input.emoji);
            if (chosenActive === undefined) chosenActive = !next.entries.some(matches);
            if (typeof chosenActive !== "boolean") throw issue("invalidData");
            next.entries = next.entries.filter((entry) => !matches(entry));
            if (chosenActive)
              next.entries.push({
                message: id,
                ...(type === "react" ? { emoji: input.emoji } : {}),
                createdAt: timestamp,
              });
            next.author = clone(person);
          }
        }
        next.updatedAt = timestamp;
        next.revision++;
        next.mutation = mutation;
        let saved;
        try {
          saved = await put(target, next, before, person, version);
        } catch (error) {
          // Intent-based retry merges concurrent reactions/reports from another tab of the same account.
          if (source.url && error.status === 409) {
            if (["edit", "delete", "restore"].includes(type)) throw issue("conflict");
            continue;
          }
          // A lost HTTP response can follow a successful commit. Verify its unique mutation before reporting failure.
          assertSession(version, person);
          try {
            saved = await target.get(next.key);
          } catch {
            /* surface original error */
          }
          if (saved?.mutation !== mutation) throw error;
        }
        if (type === "restore") {
          // Each deletion has a fresh archive key, even if another tab deletes the message again.
          try {
            assertSession(version, person);
            await target.del(before.archive);
          } catch (error) {
            if (!destroyed && version === session)
              await notify("error", { error, operation: "archive-cleanup", archive: clone(before.archive) });
          }
        }
        return saved;
      }
      throw issue("conflict");
    };

    /**
     * Invalidate pending work, detach listeners and close the resources owned by this instance.
     * @returns {Promise<void>} Resolves after cleanup. Subsequent calls resolve immediately.
     */
    this.destroy = async () => {
      if (destroyed) return;
      destroyed = true;
      generation++;
      session++;
      clearInterval(refreshTimer);
      clearTimeout(debounceTimer);
      life.abort();
      unsubscribe?.();
      cleanup.forEach((callback) => callback());
      broadcast?.close();
      closeDialog();
      // Only close the dependency owned by this instance, never a caller's shared accessor.
      if (store?.parent === this) store.close?.();
      await notify("destroy");
      listeners.clear();
    };

    /* UI: retain view references and patch only changed regions. */
    const announce = (message, error = false) => {
      if (!status) return;
      assign(status, "textContent", message);
      status.classList.toggle("error", error);
      attribute(status, "role", error ? "alert" : "status");
    };
    const assign = (element, name, value) => {
      if (element[name] !== value) element[name] = value;
    };
    const attribute = (element, name, value) => {
      if (element.getAttribute(name) !== value) element.setAttribute(name, value);
    };
    this.events = {
      /**
       * Reveal the author's initial if the requested profile picture fails to load.
       * @param {Event & {currentTarget: HTMLImageElement}} event - Image load error.
       * @returns {void}
       */
      hidePicture: event => { event.currentTarget.hidden = true; },
      /**
       * Dispatch the button's `data-action` for the current card or dialog.
       * @param {Event & {currentTarget: HTMLButtonElement}} event - Event bound to the action button by `ccm-ui`.
       * @returns {Promise<void>}
       */
      action: async ({ currentTarget: button }) => {
        if (destroyed) return;
        const action = button.dataset.action;
        const id = button.closest("[data-key]")?.dataset.key;
        const key = id && [this.data.key, "message", id];
        const more = button.closest("details.more");
        if (more) {
          more.open = false;
          more.querySelector("summary")?.focus({ preventScroll: true });
        }
        const active = dialogState;
        try {
          let saved;
          switch (action) {
            case "send":
              return composer.requestSubmit();
            case "toggle-replies": {
              const root = cards.get(keyOf(key));
              if (!root?.repliesToggle) return;
              root.repliesCollapsed = !root.repliesCollapsed;
              await render(false, button);
              return;
            }
            case "jump-to-message": {
              const parentId = currentMessage(key).replyTo;
              const target = cards.get(keyOf([this.data.key, "message", parentId]))?.element;
              if (target) {
                target.focus({ preventScroll: true });
                target.scrollIntoView({ block: "center" });
              }
              return;
            }
            case "reply":
            case "cancel-reply":
              if (!this.gui.busy) {
                replyTarget = action === "reply" ? id : null;
                updateComposer();
                textarea.focus();
              }
              return;
            case "newer":
              return scrollToLatest();
            case "refresh":
              if (source.url && store.observe && this.gui.connection !== "connected") {
                store.close?.();
                store.connect?.();
              }
              await this.refresh();
              return announce(this.labels.updated);
            case "reactions":
              return this.showReactions(key);
            case "edit":
            case "delete":
            case "report":
              return openMessageDialog(action, key);
            case "restore":
              await this.restore(key);
              return;
            case "unreport":
              await this.report(key, false);
              return;
            case "close":
              return closeDialog();
            case "react":
              if (active?.type === "reactions")
                await this.react(active.key, button.dataset.emoji, button.getAttribute("aria-pressed") !== "true");
              return;
            case "save":
              if (active?.type === "edit")
                saved = await this.edit(active.key, dialog.querySelector("textarea").value, active.revision);
              break;
            case "confirm-delete":
              if (active?.type === "delete") saved = await this.delete(active.key, active.revision);
              break;
            case "confirm-report":
              if (active?.type === "report") saved = await this.report(active.key);
              break;
          }
          if (saved && dialogState === active) closeDialog();
        } catch {
          /* ccm-ui does not await handlers. Mutations and refresh announce failures. */
        }
      },
      /**
       * Copy the textarea value into `gui.draft` and update the composer controls.
       * @returns {void}
       */
      updateDraft: () => {
        this.gui.draft = textarea.value;
        updateComposer();
      },
      /**
       * Submit on Enter when enabled, preserving Shift+Enter and IME composition.
       * @param {KeyboardEvent} event - Key press in the composer textarea.
       * @returns {void}
       */
      composerKeydown: (event) => {
        if (this.sendOnEnter && event.key === "Enter" && !event.shiftKey && !event.isComposing && !event.repeat) {
          event.preventDefault();
          if (!sendButton.disabled) composer.requestSubmit();
        }
      },
      /**
       * Start sending the draft as a message or reply. Clear it after a successful save if it is still current.
       * @param {SubmitEvent} event - Submission of the composer form.
       * @returns {void}
       */
      submitMessage: (event) => {
        event.preventDefault();
        if (sendButton.disabled || destroyed) return;
        const draft = textarea.value,
          version = session;
        const submission = replyTarget ? this.reply([this.data.key, "message", replyTarget], draft) : this.send(draft);
        void submission
          .then((saved) => {
            if (saved && version === session && textarea.value === draft) {
              textarea.value = "";
              this.gui.draft = "";
              replyTarget = null;
              updateComposer();
              const reply = saved.thread && cards.get(keyOf(saved.key))?.element;
              if (reply) {
                reply.focus({ preventScroll: true });
                reply.scrollIntoView({ block: "nearest" });
              } else textarea.focus();
            }
          })
          .catch(() => {});
      },
      /**
       * Hide the new-message indicator once the reader scrolls close to the latest entry.
       * @returns {void}
       */
      scrollHistory: () => {
        if (nearLatest()) newer.hidden = true;
      },
      /**
       * Handle a native dialog cancellation request, keeping the dialog open during a write.
       * @param {Event} event - The dialog's `cancel` event.
       * @returns {void}
       */
      cancelDialog: (event) => {
        event.preventDefault();
        if (!this.gui.busy) closeDialog();
      },
      /**
       * Dismiss an idle dialog when the dialog itself receives the click.
       * @param {MouseEvent} event - Click on the dialog or one of its descendants.
       * @returns {void}
       */
      dialogBackdrop: (event) => {
        if (event.target === dialog && !this.gui.busy) closeDialog();
      },
    };

    // Bind only fresh view roots, before mounting child components or adding dynamic controls.
    const bindView = (element) => {
      this.ui.bind(element, this);
      return element;
    };
    const createButton = (...args) => bindView(this.views.button(this, ...args));

    const mount = () => {
      const parts = this.views.main(this);
      ({
        shell,
        list,
        composer,
        composerHome,
        count,
        replyContext,
        replyLabel,
        textarea,
        sendButton,
        hint,
        status,
        connection,
        counter,
        empty,
        newer,
        dialog,
        userSlot,
      } = parts);
      const { top, bottom } = parts;
      for (const [key, value] of Object.entries(this.theme || {}))
        if (/^[a-z][a-z0-9-]*$/.test(key)) shell.style.setProperty(`--chat-${key}`, String(value));
      bindView(shell);
      this.element.replaceChildren(shell);
      if (this.styles) {
        const overrides = document.createElement("style");
        overrides.textContent = this.styles;
        this.element.parentNode.append(overrides);
        cleanup.push(() => overrides.remove());
      }
      this.dom = { shell, history: list, composer, textarea, dialog, top, bottom, user: userSlot };
      updateComposer();
      renderConnection();
      announce(this.labels.loading);
    };
    const nearLatest = () =>
      (this.newestFirst ? list.scrollTop : list.scrollHeight - list.clientHeight - list.scrollTop) <=
      this.scrollThreshold;
    const scrollToLatest = () => {
      list.scrollTop = this.newestFirst ? 0 : list.scrollHeight;
      newer.hidden = true;
    };
    const updateComposer = () => {
      if (!composer) return;
      const person = actor();
      const parent = replyTarget && state.find(record => record.kind === "message" && record.key[2] === replyTarget);
      if (composerHome) {
        const card = person && parent && !parent.deleted && cards.get(keyOf(parent.key));
        const slot = card && !card.element.hidden && card.replySlot;
        const destination = slot || composerHome;
        if (composer.parentElement !== destination) {
          const focused = focusedElement();
          destination.append(composer);
          if (composer.contains(focused)) focused.focus({ preventScroll: true });
        }
      }
      if (replyContext) {
        assign(replyContext, "hidden", !replyTarget || !person);
        if (replyTarget) assign(replyLabel, "textContent", parent && !parent.deleted
          ? this.labels.replyingTo.replace("{name}", () => parent.author.name) : this.labels.unavailable);
      }
      const sendLabel = replyTarget ? this.labels.sendReply : this.labels.send;
      assign(sendButton, "title", sendLabel);
      attribute(sendButton, "aria-label", sendLabel);
      const caption = sendButton.querySelector(".send-label");
      if (caption) assign(caption, "textContent", sendLabel);
      assign(hint, "hidden", Boolean(person));
      assign(hint, "textContent", this.user ? this.labels.loginHint : this.labels.readonly);
      assign(textarea.parentElement, "hidden", !person);
      assign(counter, "hidden", !person);
      assign(counter, "textContent", `${textarea.value.length} / ${this.maxLength} ${this.labels.counter}`);
      assign(
        sendButton,
        "disabled",
        !person || this.gui.busy || Boolean(replyTarget && (!parent || parent.deleted)) ||
          !textarea.value.trim() || textarea.value.length > this.maxLength,
      );
      // Keep drafts editable while saving; clear only the exact submitted draft after confirmation.
      attribute(composer, "aria-busy", String(this.gui.busy));
      if (dialog)
        for (const control of dialog.querySelectorAll("button, textarea")) assign(control, "disabled", this.gui.busy);
    };
    const renderConnection = () => {
      if (!connection) return;
      const value = this.gui.connection;
      assign(connection, "textContent", this.labels[value === "connected" ? "live" : value] || value);
      attribute(connection, "data-state", value);
    };

    const reactionGroups = (message) => {
      const groups = new Map();
      for (const record of state.filter((record) => record.kind === "reactions")) {
        for (const emoji of new Set(
          record.entries.filter((entry) => entry.message === message.key[2]).map((entry) => entry.emoji),
        )) {
          if (!groups.has(emoji)) groups.set(emoji, []);
          groups.get(emoji).push(clone(record.author));
        }
      }
      return [...groups].map(([emoji, users]) => ({
        emoji,
        users: users.sort((a, b) => ownerOf(a).localeCompare(ownerOf(b))),
      }));
    };
    const reportsFor = (message) =>
      state.filter(
        (record) => record.kind === "reports" && record.entries.some((entry) => entry.message === message.key[2]),
      );
    /**
     * Read reaction details from the current snapshot, including for signed-out visitors.
     * @param {MessageKey} key - Full key of the message.
     * @returns {{emoji: string, users: ChatAuthor[]}[]} Groups with users sorted by account identity.
     * A missing or deleted message yields an empty array.
     */
    this.getReactions = (key) => {
      const message = state.find((record) => record.kind === "message" && equal(record.key, key));
      return message && !message.deleted ? reactionGroups(message) : [];
    };

    const replyExcerpt = (parent) => {
      if (!parent) return this.labels.unavailable;
      if (parent.deleted) return this.labels.deleted;
      const text = parent.text.trim().replace(/\s+/gu, " ");
      if (text.length <= this.replyPreviewLength) return text;
      const characters = Array.from(text);
      return characters.length > this.replyPreviewLength
        ? characters.slice(0, this.replyPreviewLength).join("").trimEnd() + "…" : text;
    };

    /** Update a retained card. Each region's signature lists the inputs that affect its DOM.
     * Include dependent records here, such as the readable `replyTo` target for a reply preview.
     * The changed region names are exposed to `render-message` listeners.
     */
    const patchCard = async (card, message, parent, replyCount, hidden) => {
      const person = actor(),
        groups = message.deleted ? [] : reactionGroups(message);
      const reports = reportsFor(message),
        ownReport = reports.some((record) => isOwner(record, person));
      const changed = [];
      const patch = (name, value, apply) => {
        const signature = JSON.stringify(value);
        if (card.signatures[name] === signature) return;
        card.signatures[name] = signature;
        apply();
        changed.push(name);
      };
      const showPreview = message.replyTo !== message.thread;
      patch("thread", [replyCount, hidden, replyCount > 0 && card.repliesCollapsed], () => {
        assign(card.element, "hidden", hidden);
        const toggle = card.repliesToggle;
        if (!toggle) return;
        assign(toggle, "hidden", !replyCount);
        if (replyCount) {
          const label = replyCount === 1 ? this.labels.oneReply : this.labels.replyCount.replace("{count}", String(replyCount));
          assign(toggle, "textContent", label);
          attribute(toggle, "aria-expanded", String(!card.repliesCollapsed));
        }
      });
      const excerpt = showPreview ? replyExcerpt(parent) : "";
      patch("reply", [message.replyTo, showPreview, excerpt, showPreview && Boolean(parent)], () => {
        card.element.classList.toggle("reply", Boolean(message.replyTo));
        if (card.replyPreview) {
          assign(card.replyPreview, "hidden", !showPreview);
          assign(card.replyPreview, "disabled", !showPreview || !parent);
          assign(card.replyPreview, "title", showPreview && parent ? this.labels.jumpToMessage : "");
          assign(card.replyExcerpt, "textContent", excerpt);
        }
      });
      patch("meta", [message.author, message.createdAt, message.editedAt, message.deleted], () => {
        assign(card.author, "textContent", message.author.name);
        assign(card.author, "title", ownerOf(message.author));
        assign(card.initial || card.avatar, "textContent", [...message.author.name.trim()][0]?.toLocaleUpperCase() || "?");
        assign(card.time, "dateTime", message.createdAt);
        assign(
          card.time,
          "textContent",
          new Intl.DateTimeFormat(this.locale, this.dateFormat).format(new Date(message.createdAt)),
        );
        assign(card.time, "title", new Date(message.createdAt).toLocaleString(this.locale));
        assign(card.edited, "hidden", !message.editedAt || message.deleted);
      });
      if (card.picture) {
        const picture = isOwner(message, person) ? displayedPicture : null;
        patch("avatar", picture, () => {
          card.picture.hidden = !picture;
          if (picture) card.picture.src = picture;
          else card.picture.removeAttribute("src");
        });
      }
      patch("body", [message.deleted, message.text], () => {
        card.body.replaceChildren();
        if (message.deleted)
          card.body.append(this.views.icon(this, "delete"), document.createTextNode(this.labels.deleted));
        else card.body.textContent = message.text;
        card.body.classList.toggle("deleted", message.deleted);
      });
      patch("report", [message.deleted, reports.length], () => {
        card.flag.hidden = message.deleted || !reports.length;
        card.flag.replaceChildren(
          this.views.icon(this, "report"),
          document.createTextNode(`${this.labels.reported} (${reports.length})`),
        );
        card.flag.title = this.labels.reportHint;
        card.element.classList.toggle("reported", !message.deleted && reports.length > 0);
      });
      patch("reactions", [groups, person && ownerOf(person), this.features.reactions], () => {
        const chips = new Map([...card.reactions.children].map((chip) => [chip.dataset.emoji, chip]));
        const retained = new Set();
        let cursor = card.reactions.firstElementChild;
        for (const group of groups) {
          const own = Boolean(person && group.users.some((user) => ownerOf(user) === ownerOf(person)));
          const label = `${group.emoji} ${group.users.length} · ${group.users.map((user) => user.name).join(", ")}`;
          const chip = chips.get(group.emoji) || createButton(label, "reactions", null, "reaction-chip");
          attribute(chip, "data-emoji", group.emoji);
          attribute(chip, "aria-label", label);
          assign(chip, "title", label);
          assign(chip, "textContent", `${group.emoji} ${group.users.length}`);
          chip.classList.toggle("own", own);
          if (chip !== cursor) card.reactions.insertBefore(chip, cursor);
          cursor = chip.nextElementSibling;
          retained.add(chip);
        }
        for (const chip of chips.values())
          if (!retained.has(chip)) {
            if (focusedElement() === chip) list.focus({ preventScroll: true });
            chip.remove();
          }
      });
      patch("actions", [message.deleted, isOwner(message, person), Boolean(person), this.features], () => {
        const focused = focusedElement();
        const focusLabel = card.actions.contains(focused) || card.secondary?.contains(focused)
          ? focused.getAttribute("aria-label") : null;
        card.actions.replaceChildren();
        const secondary = card.secondary || card.actions;
        card.secondary?.replaceChildren();
        if (card.more) card.more.hidden = true;
        card.reportButton = null;
        if (!person) return;
        if (message.deleted) {
          if (isOwner(message, person) && this.features.restore)
            card.actions.append(createButton(this.labels.restore, "restore", null, "text-action"));
        } else {
          if (this.features.reactions)
            card.actions.append(createButton(this.labels.reaction, "reactions", "reaction", "icon-button"));
          if (this.features.replies)
            card.actions.append(createButton(this.labels.reply, "reply", null, "text-action"));
          if (isOwner(message, person) && this.features.edit)
            secondary.append(createButton(this.labels.edit, "edit", null, "text-action"));
          if (isOwner(message, person) && this.features.delete)
            secondary.append(createButton(this.labels.delete, "delete", null, "text-action"));
          if (this.features.reports) {
            card.reportButton = createButton(this.labels.report, "report", null, "text-action");
            secondary.append(card.reportButton);
          }
        }
        if (card.more) {
          card.more.hidden = !secondary.childElementCount;
          if (card.more.hidden) card.more.open = false;
        }
        if (focusLabel)
          [...card.element.querySelectorAll("button")]
            .find((child) => child.getAttribute("aria-label") === focusLabel)
            ?.focus({ preventScroll: true });
      });
      if (card.reportButton) {
        const action = ownReport ? "unreport" : "report",
          label = this.labels[action];
        if (
          (card.reportButton.dataset.action !== action || card.reportButton.title !== label) &&
          !changed.includes("actions")
        )
          changed.push("actions");
        attribute(card.reportButton, "data-action", action);
        assign(card.reportButton, "title", label);
        attribute(card.reportButton, "aria-label", label);
        assign(card.reportButton, "textContent", label);
        card.reportButton.classList.toggle("flagged", ownReport);
      }
      if (changed.length)
        await notify("render-message", {
          message: clone(message),
          element: card.element,
          slot: card.extension,
          changed,
        });
      return changed.length > 0;
    };

    /** Order thread starters and their replies, then reconcile cards by full message key.
     * Readers browsing older entries retain their scroll anchor as cards are inserted or removed.
     */
    const render = async (forceLatest = false, scrollAnchor = null) => {
      if (!list || destroyed) return;
      const version = ++renderVersion;
      displayedPicture = viewerPicture();
      const followLatest = !scrollAnchor && (forceLatest || nearLatest()),
        scroll = list.scrollTop,
        ordered = messages();
      if (this.newestFirst) ordered.reverse();
      const byId = new Map(ordered.map(message => [message.key[2], message]));
      const roots = [], threads = new Map();
      for (const message of ordered) {
        const root = byId.get(message.thread);
        if (root && !root.thread) {
          if (!threads.has(message.thread)) threads.set(message.thread, []);
          threads.get(message.thread).push(message);
        } else {
          // A reply is still readable when the thread starter was removed or its read access changed.
          roots.push(message);
        }
      }
      const visible = roots.flatMap(root => [root, ...(threads.get(root.key[2]) || [])]);
      if (count) assign(count, "textContent", `(${visible.filter(message => !message.deleted).length})`);
      const ids = new Set(visible.map((message) => keyOf(message.key)));
      const listTop = list.getBoundingClientRect().top;
      const anchor = scrollAnchor || (!followLatest &&
        Array.from(list.children).find(
          (element) => element !== empty && !element.hidden && element.getBoundingClientRect().bottom > listTop,
        ));
      const anchorTop = anchor && anchor.getBoundingClientRect().top;
      const changed = [],
        removed = [];
      for (const [key, card] of cards)
        if (!ids.has(key)) {
          if (card.element.contains(focusedElement())) list.focus({ preventScroll: true });
          card.element.remove();
          cards.delete(key);
          removed.push(key);
        }
      let cursor = list.firstElementChild;
      let added = false;
      for (const message of visible) {
        const key = keyOf(message.key);
        const root = threads.has(message.thread) && cards.get(keyOf(byId.get(message.thread).key));
        const hidden = Boolean(root && root.repliesCollapsed && root.repliesToggle);
        let card = cards.get(key);
        if (!card) {
          card = this.views.message(this, message);
          attribute(card.element, "data-key", message.key[2]);
          bindView(card.element);
          card.signatures = {};
          card.repliesCollapsed = this.repliesCollapsed;
          cards.set(key, card);
          if (!hidden) added = true;
        }
        if (card.element !== cursor) list.insertBefore(card.element, cursor);
        cursor = card.element.nextElementSibling;
        if (await patchCard(card, message, byId.get(message.replyTo), threads.get(message.key[2])?.length || 0, hidden))
          changed.push(card.element);
        if (version !== renderVersion || destroyed) return;
      }
      assign(empty, "hidden", visible.length > 0);
      if (list.lastElementChild !== empty) list.append(empty);
      if (followLatest) scrollToLatest();
      else {
        list.scrollTop = anchor?.isConnected ? scroll + anchor.getBoundingClientRect().top - anchorTop : scroll;
        if (added) newer.hidden = false;
      }
      if (!status.classList.contains("error")) announce("");
      updateComposer();
      renderConnection();
      if (dialogState?.type === "reactions") updateReactionDialog();
      if (changed.length || removed.length) await notify("render", { changed, removed, dom: this.dom });
    };

    const currentMessage = (key) =>
      requireMessage(
        state.find((record) => equal(record.key, key)),
        key,
      );
    const openDialog = (title, type, message) => {
      if (this.gui.busy) return false;
      closeDialog();
      dialogTrigger = focusedElement();
      dialogState = { type, key: clone(message.key), revision: message.revision };
      dialogSignature = "";
      dialog.replaceChildren(this.views.dialogHeading(this, title));
      dialog.setAttribute("aria-label", title);
      dialog.showModal();
      return true;
    };
    const bindDialogContents = () => {
      for (const child of dialog.children) bindView(child);
    };
    const closeDialog = () => {
      if (!dialogState) return;
      dialog?.close();
      dialogState = null;
      dialogSignature = "";
      if (dialogTrigger?.isConnected) dialogTrigger.focus({ preventScroll: true });
      dialogTrigger = null;
    };
    const openMessageDialog = (type, key) => {
      const message = currentMessage(key);
      if (!openDialog(this.labels[`${type}Title`], type, message)) return;
      if (type === "edit") this.views.editor(this, dialog, message.text);
      else this.views.confirmation(this, dialog, type);
      bindDialogContents();
    };
    /**
     * Open the mounted chat's reaction dialog. If a write is active, the call returns immediately.
     * @param {MessageKey} key - Full key of a visible, undeleted message.
     * @returns {void}
     * @throws {Error} If the message is unavailable.
     */
    this.showReactions = (key) => {
      const message = currentMessage(key);
      if (message.deleted) throw issue("unavailable");
      if (!openDialog(this.labels.reactions, "reactions", message)) return;
      dialog.append(this.views.reactionDetails(this));
      bindDialogContents();
      updateReactionDialog();
      void notify("reaction-details", { key: clone(key), reactions: reactionGroups(message) });
    };
    // Keep open reaction details and keyboard focus stable when another participant reacts.
    const reconcile = (parent, values, keyOf, field, create, update) => {
      const previous = new Map([...parent.children].map((child) => [child.dataset[field], child]));
      let cursor = parent.firstElementChild;
      for (const value of values) {
        const key = keyOf(value);
        const child = previous.get(key) || create(value);
        previous.delete(key);
        if (child.dataset[field] !== key) child.dataset[field] = key;
        update(child, value);
        if (child !== cursor) parent.insertBefore(child, cursor);
        cursor = child.nextElementSibling;
      }
      for (const child of previous.values()) child.remove();
    };
    const updateReactionDialog = () => {
      const message = state.find((record) => equal(record.key, dialogState.key));
      if (!message || message.deleted) {
        closeDialog();
        return;
      }
      const groups = reactionGroups(message),
        person = actor();
      const signature = JSON.stringify([groups, person, this.features.reactions, this.emojis]);
      if (signature === dialogSignature) return;
      dialogSignature = signature;
      const content = dialog.querySelector(".reaction-details");
      const palette = content.querySelector(".palette");
      assign(palette, "hidden", !person || !this.features.reactions);
      if (!palette.hidden) {
        const selected = new Set(
          groups
            .filter((group) => group.users.some((user) => ownerOf(user) === ownerOf(person)))
            .map((group) => group.emoji),
        );
        reconcile(
          palette,
          this.emojis,
          (emoji) => emoji,
          "emoji",
          (emoji) => createButton(emoji, "react", null, "emoji-button"),
          (choice, emoji) => attribute(choice, "aria-pressed", String(selected.has(emoji))),
        );
      }
      assign(content.querySelector(".muted"), "hidden", groups.length > 0);
      const groupList = content.querySelector(".reaction-groups");
      reconcile(
        groupList,
        groups,
        (group) => group.emoji,
        "emoji",
        (group) => bindView(this.views.reactionGroup(group.emoji, this)),
        (section, group) => {
          assign(section.querySelector("h3"), "textContent", `${group.emoji} · ${group.users.length}`);
          reconcile(
            section.querySelector("ul"),
            group.users,
            ownerOf,
            "identity",
            (user) => bindView(this.views.reactionUser(user, ownerOf(user), this)),
            (item, user) => assign(item.firstElementChild, "textContent", user.name),
          );
        },
      );
      updateComposer();
    };
  },
};

/** @typedef {[string, "message", string]} MessageKey Full store key: chat ID, record kind, message ID. */
/** @typedef {{realm: string, key: string, name: string}} ChatAuthor Public account identity and display name. */
/** @typedef {{app: InstanceType<typeof component.Instance>, type: string} & Record<string, any>} ChatEvent */

/**
 * Fields shared by the public records returned by the chat API.
 * @typedef {object} PublicChatRecord
 * @property {string} chat
 * @property {true} public
 * @property {ChatAuthor} author
 * @property {{owner: string, access: {get: string, set: string, del: string}, grants?: {user?: string, group?: string, allow: string[]}[]}} _
 * @property {number} revision
 * @property {string} mutation
 * @property {string} updatedAt
 */

/**
 * @typedef {PublicChatRecord & {
 *   kind: "message", key: MessageKey, text: string, createdAt: string, editedAt: string|null,
 *   deleted: boolean, deletedAt: string|null, archive: [string, "archive", string]|null,
 *   replyTo?: string, thread?: string
 * }} MessageRecord
 */

/**
 * @typedef {PublicChatRecord & {
 *   kind: "reactions", key: [string, "reactions", string, string],
 *   entries: {message: string, emoji: string, createdAt: string}[]
 * }} ReactionRecord
 */

/**
 * @typedef {PublicChatRecord & {
 *   kind: "reports", key: [string, "reports", string, string],
 *   entries: {message: string, createdAt: string}[]
 * }} ReportRecord
 */
