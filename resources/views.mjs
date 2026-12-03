/**
 * The chat instance passed to views after ccm has resolved its dependencies.
 * @typedef {Omit<import("../ccm.chat.mjs").ChatEvent["app"], "views" | "labels" | "icons"> & {
 *   ui: typeof import("../libs/ccm-ui/ccm-ui-1.0.0.mjs"), views: typeof import("./views.mjs"),
 *   labels: typeof import("./content.mjs").labels.en & Record<string, string>, icons: Record<string, string>,
 *   title: string, subtitle: string, maxLength: number, newestFirst: boolean, composerFirst: boolean
 * }} ChatViewApp
 */

/**
 * Nodes retained when the instance mounts. `top` and `bottom` are extension slots.
 * @typedef {{
 *   shell: HTMLElement, userSlot: HTMLElement, top: HTMLElement, bottom: HTMLElement,
 *   list: HTMLElement, empty: HTMLElement, newer: HTMLButtonElement, connection: HTMLElement,
 *   composer: HTMLFormElement, textarea: HTMLTextAreaElement, sendButton: HTMLButtonElement,
 *   hint: HTMLElement, replyContext: HTMLElement, replyLabel: HTMLElement, status: HTMLElement,
 *   counter: HTMLElement, dialog: HTMLDialogElement, count: HTMLElement, composerHome: HTMLElement
 * }} MainView
 */

/**
 * Nodes patched independently when a message or related record changes.
 * @typedef {{
 *   element: HTMLElement, avatar: HTMLElement, initial: HTMLElement, picture: HTMLImageElement,
 *   author: HTMLElement, time: HTMLTimeElement,
 *   edited: HTMLElement, body: HTMLElement, flag: HTMLElement, replyPreview: HTMLButtonElement,
 *   replyExcerpt: HTMLElement, reactions: HTMLElement,
 *   actions: HTMLElement, extension: HTMLElement, more: HTMLDetailsElement, secondary: HTMLElement,
 *   replySlot: HTMLElement, repliesToggle: HTMLButtonElement
 * }} MessageView
 */

/**
 * Collect the HTML elements that declare a `data-ref` in the view template.
 * @param {HTMLElement} element - Root of a newly built view.
 * @returns {Record<string, HTMLElement>} Descendants keyed by their reference name.
 */
function refs(element) {
  const children = /** @type {NodeListOf<HTMLElement>} */ (element.querySelectorAll("[data-ref]"));
  return Object.fromEntries(Array.from(children, child => [child.dataset.ref, child]));
}

/**
 * Render a decorative icon from the configured SVG markup.
 * @param {ChatViewApp} app - Chat instance supplying the template helpers and trusted icons.
 * @param {string} name - Key in `app.icons`.
 * @returns {HTMLSpanElement} Icon wrapper hidden from assistive technology.
 */
export function icon(app, name) {
  // Only configured SVG markup is trusted. Labels and account data use normal escaped interpolation.
  return /** @type {HTMLSpanElement} */ (app.ui.html`<span class="icon" aria-hidden="true">${app.ui.raw(app.icons[name])}</span>`);
}

/**
 * Create a button that dispatches its action through `app.events.action` once bound.
 * @param {ChatViewApp} app - Chat instance supplying the icon view and template helpers.
 * @param {string} label - Accessible name and tooltip, also used as the visible text for text buttons.
 * @param {string} action - Command stored in `data-action`, such as `reply` or `confirm-delete`.
 * @param {string|null} [iconName] - Key in `app.icons`. Omit or pass `null` for a text button.
 * @param {string} [className=""] - Space-separated CSS classes.
 * @returns {HTMLButtonElement} Button with `data-on-click="action"` and the requested `data-action`.
 */
export function button(app, label, action, iconName, className = "") {
  const content = iconName ? app.views.icon(app, iconName) : label;
  return /** @type {HTMLButtonElement} */ (app.ui.html`<button type="button" class="${className}" data-on-click="action" data-action="${action}" title="${label}" aria-label="${label}">${content}</button>`);
}

/**
 * Build the chat shell. The instance binds it once and mounts the optional user component in `userSlot`.
 * @param {ChatViewApp} app - Chat instance with the resolved labels, configuration and view factories.
 * @returns {MainView} Shell and live references to its controls, history, dialog and extension slots.
 */
export function main(app) {
  const { labels, ui, views } = app;
  const sendButton = views.button(app, labels.send, "send", "send", "send");
  sendButton.append(ui.html`<span class="send-label">${labels.send}</span>`);
  const newer = views.button(app, labels.newer, "newer", null, app.newestFirst ? "newer at-top" : "newer");
  newer.hidden = true;

  const shell = /** @type {HTMLElement} */ (ui.html`
    <section class="chat" lang="${labels.lang}" aria-label="${app.title}">
      <header class="header">
        <div class="heading">
          <h1>${app.title} <span class="entry-count" data-ref="count"></span></h1><p>${app.subtitle}</p>
        </div>
        <div class="header-controls">
          <div class="utilities">
            <span class="connection" data-ref="connection"></span>
            ${views.button(app, labels.refresh, "refresh", "restore", "icon-button")}
          </div>
          <div class="user-slot" data-ref="userSlot"></div>
        </div>
      </header>
      <div class="extension-top" data-ref="top"></div>
      <div class="conversation">
        <div class="history-panel">
          <div class="history" data-ref="list" data-on-scroll="scrollHistory" tabindex="0" role="log" aria-label="${labels.history}"
               aria-live="polite" aria-relevant="additions text">
            <div class="empty" data-ref="empty">
              ${views.icon(app, "chat")}<h2>${labels.empty}</h2><p>${labels.emptyHint}</p>
            </div>
          </div>
          ${newer}
        </div>
        <div class="extension-bottom" data-ref="bottom"></div>
        <div class="composer-home" data-ref="composerHome">
          <form class="composer" data-ref="composer" data-on-submit="submitMessage">
            <p class="hint" data-ref="hint"></p>
            <div class="reply-context" data-ref="replyContext" hidden>
              <span data-ref="replyLabel"></span>
              ${views.button(app, labels.cancelReply, "cancel-reply", "close", "icon-button")}
            </div>
            <div class="input">
              <textarea data-ref="textarea" data-on-input="updateDraft" data-on-keydown="composerKeydown" rows="1" maxlength="${app.maxLength}"
                        placeholder="${labels.placeholder}" aria-label="${labels.message}"></textarea>
              ${sendButton}
            </div>
            <div class="composer-foot">
              <p class="status" data-ref="status" role="status" aria-live="polite"></p>
              <span class="counter" data-ref="counter"></span>
            </div>
          </form>
        </div>
      </div>
      <dialog class="dialog" data-ref="dialog" data-on-cancel="cancelDialog" data-on-click="dialogBackdrop" aria-label="${labels.message}"></dialog>
    </section>`);
  const parts = /** @type {MainView} */ ({ ...refs(shell), shell, sendButton, newer });
  if (app.composerFirst) parts.composerHome.parentElement?.prepend(parts.composerHome);
  return parts;
}

/**
 * Create a card for the instance to populate and update in place.
 * Keep the root focusable for reply jumps and `extension` available for per-message hooks.
 * @param {ChatViewApp} app - Chat instance supplying labels and template helpers.
 * @param {import("../ccm.chat.mjs").MessageRecord} message - Public record represented by the card.
 * @returns {MessageView} Card root and the named descendants used by `patchCard()`.
 */
export function message(app, message) {
  const element = /** @type {HTMLElement} */ (app.ui.html`
    <article class="message" data-key="${message.key[2]}" tabindex="-1">
      <span class="avatar" data-ref="avatar" aria-hidden="true">
        <span data-ref="initial"></span>
        <img data-ref="picture" alt="" hidden loading="lazy" referrerpolicy="no-referrer" data-on-error="hidePicture">
      </span>
      <div class="message-content">
        <div class="byline">
          <div class="meta">
            <strong class="author" data-ref="author"></strong><time data-ref="time"></time>
            <span class="edited" data-ref="edited">${app.labels.edited}</span>
          </div>
          <details class="more" data-ref="more" hidden>
            <summary aria-label="${app.labels.more}" title="${app.labels.more}">${app.views.icon(app, "more")}</summary>
            <div class="more-actions" data-ref="secondary"></div>
          </details>
        </div>
        <button type="button" class="reply-preview" data-ref="replyPreview" data-on-click="action" data-action="jump-to-message" hidden>
          <span class="reply-excerpt" data-ref="replyExcerpt"></span>
        </button>
        <div class="body" data-ref="body"></div>
        <p class="flag" data-ref="flag"></p>
        <div class="message-tools">
          <div class="reactions" data-ref="reactions"></div>
          <div class="actions" data-ref="actions"></div>
        </div>
        <div class="message-extension" data-ref="extension"></div>
        <div class="reply-slot" data-ref="replySlot"></div>
        <button type="button" class="replies-toggle" data-ref="repliesToggle" data-action="toggle-replies"
                data-on-click="action" hidden></button>
      </div>
    </article>`);
  return /** @type {MessageView} */ ({ element, ...refs(element) });
}

/**
 * Build the header shared by the chat dialogs.
 * @param {ChatViewApp} app - Chat instance supplying the localized close button.
 * @param {string} title - Localized dialog heading.
 * @returns {HTMLDivElement} Header containing the heading and a button with the `close` action.
 */
export function dialogHeading(app, title) {
  return /** @type {HTMLDivElement} */ (app.ui.html`<div class="dialog-heading">
    <h2>${title}</h2>${app.views.button(app, app.labels.close, "close", "close", "icon-button")}
  </div>`);
}

/**
 * Append and focus the textarea read by the `save` action.
 * @param {ChatViewApp} app - Chat instance supplying the length limit, labels and buttons.
 * @param {HTMLDialogElement} dialog - Open dialog that already contains its heading.
 * @param {string} text - Current message text to place in the editor.
 * @returns {void} Appends the editor and its controls directly to `dialog`.
 */
export function editor(app, dialog, text) {
  const input = /** @type {HTMLTextAreaElement} */ (app.ui.html`<textarea rows="6" maxlength="${app.maxLength}" aria-label="${app.labels.message}"></textarea>`);
  input.value = text;
  dialog.append(input, app.ui.html`<div class="dialog-actions">
    ${app.views.button(app, app.labels.cancel, "close", null, "secondary")}
    ${app.views.button(app, app.labels.save, "save", null, "primary")}
  </div>`);
  input.focus();
}

/**
 * Add a confirmation prompt for deleting or reporting a message.
 * @param {ChatViewApp} app - Chat instance supplying localized prompts and buttons.
 * @param {HTMLDialogElement} dialog - Open dialog that already contains its heading.
 * @param {"delete"|"report"} type - Determines the prompt and the `confirm-delete` or `confirm-report` action.
 * @returns {void} Appends the prompt and its controls directly to `dialog`.
 */
export function confirmation(app, dialog, type) {
  dialog.append(app.ui.html`
    <p class="dialog-description">${app.labels[type + "Description"]}</p>
    <div class="dialog-actions">
      ${app.views.button(app, app.labels.cancel, "close", null, "secondary")}
      ${app.views.button(app, app.labels[type], `confirm-${type}`, null, type === "delete" ? "danger" : "primary")}
    </div>`);
}

/**
 * Build the reaction dialog body for incremental updates.
 * @param {ChatViewApp} app - Chat instance supplying reaction labels and template helpers.
 * @returns {HTMLDivElement} A `.reaction-details` root containing `.palette`, `.muted` and `.reaction-groups`.
 */
export function reactionDetails(app) {
  return /** @type {HTMLDivElement} */ (app.ui.html`<div class="reaction-details">
    <div class="palette" aria-label="${app.labels.reaction}"></div>
    <p class="muted">${app.labels.noReactions}</p>
    <div class="reaction-groups"></div>
  </div>`);
}

/**
 * Create a section for one emoji in the reaction dialog.
 * @param {string} emoji - Emoji shared by the participants in this group.
 * @param {ChatViewApp} app - Chat instance supplying the template helpers.
 * @returns {HTMLElement} Section keyed by `data-emoji` with an `h3` for the count and a `ul` for the participants.
 */
export function reactionGroup(emoji, app) {
  return /** @type {HTMLElement} */ (app.ui.html`<section class="reaction-group" data-emoji="${emoji}"><h3></h3><ul></ul></section>`);
}

/**
 * Create a participant row in an emoji group.
 * @param {import("../ccm.chat.mjs").ChatAuthor} user - Public identity of the participant who reacted.
 * @param {string} identity - Stable `realm:key` used to identify the row across updates.
 * @param {ChatViewApp} app - Chat instance supplying the template helpers.
 * @returns {HTMLLIElement} Row keyed by `data-identity`. Its first child holds the updatable display name.
 */
export function reactionUser(user, identity, app) {
  return /** @type {HTMLLIElement} */ (app.ui.html`<li data-identity="${identity}"><span>${user.name}</span><small>${identity}</small></li>`);
}
