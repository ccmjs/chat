/** Templates create new elements. The chat instance keeps their references for live updates. */
function refs(element) {
  return Object.fromEntries(Array.from(element.querySelectorAll("[data-ref]"), child => [child.dataset.ref, child]));
}

export function icon(app, name) {
  // Only configured SVG markup is trusted. Labels and account data use normal escaped interpolation.
  return app.ui.html`<span class="icon" aria-hidden="true">${app.ui.raw(app.icons[name])}</span>`;
}

export function button(app, label, action, iconName, className = "") {
  const content = iconName ? app.views.icon(app, iconName) : label;
  return app.ui.html`<button type="button" class="${className}" data-on-click="action" data-action="${action}" title="${label}" aria-label="${label}">${content}</button>`;
}

export function main(app) {
  const { labels, ui, views } = app;
  const sendButton = views.button(app, labels.send, "send", "send", "send");
  sendButton.append(ui.html`<span class="send-label">${labels.send}</span>`);
  const newer = views.button(app, labels.newer, "newer", null, app.newestFirst ? "newer at-top" : "newer");
  newer.hidden = true;

  const shell = ui.html`
    <section class="chat" lang="${labels.lang}" aria-label="${app.title}">
      <header class="header">
        <div class="heading">
          <h1>${app.title}</h1><p>${app.subtitle}</p>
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
        <form class="composer" data-ref="composer" data-on-submit="submitMessage">
          <p class="hint" data-ref="hint"></p>
          <div class="reply-context" data-ref="replyContext" hidden>
            <span data-ref="replyLabel"></span>
            ${views.button(app, labels.cancelReply, "cancel-reply", "close", "icon-button")}
          </div>
          <div class="input">
            <textarea data-ref="textarea" data-on-input="updateDraft" data-on-keydown="composerKeydown" rows="2" maxlength="${app.maxLength}"
                      placeholder="${labels.placeholder}" aria-label="${labels.message}"></textarea>
            ${sendButton}
          </div>
          <div class="composer-foot">
            <p class="status" data-ref="status" role="status" aria-live="polite"></p>
            <span class="counter" data-ref="counter"></span>
          </div>
        </form>
      </div>
      <dialog class="dialog" data-ref="dialog" data-on-cancel="cancelDialog" data-on-click="dialogBackdrop" aria-label="${labels.message}"></dialog>
    </section>`;
  return { ...refs(shell), shell, sendButton, newer };
}

export function message(app, message) {
  const element = app.ui.html`
    <article class="message" data-key="${message.key[2]}" tabindex="-1">
      <span class="avatar" data-ref="avatar" aria-hidden="true"></span>
      <div class="message-content">
        <button type="button" class="reply-preview" data-ref="replyPreview" data-on-click="action" data-action="jump-to-message" hidden>
          <span class="reply-info" data-ref="replyInfo"></span>
          <span class="reply-excerpt" data-ref="replyExcerpt"></span>
        </button>
        <div class="meta">
          <strong class="author" data-ref="author"></strong><time data-ref="time"></time>
          <span class="edited" data-ref="edited">${app.labels.edited}</span>
        </div>
        <div class="body" data-ref="body"></div>
        <p class="flag" data-ref="flag"></p>
        <div class="message-tools">
          <div class="reactions" data-ref="reactions"></div>
          <div class="actions" data-ref="actions"></div>
        </div>
        <div class="message-extension" data-ref="extension"></div>
      </div>
    </article>`;
  return { element, ...refs(element) };
}

export function dialogHeading(app, title) {
  return app.ui.html`<div class="dialog-heading">
    <h2>${title}</h2>${app.views.button(app, app.labels.close, "close", "close", "icon-button")}
  </div>`;
}

export function editor(app, dialog, text) {
  const input = app.ui.html`<textarea rows="6" maxlength="${app.maxLength}" aria-label="${app.labels.message}"></textarea>`;
  input.value = text;
  dialog.append(input, app.ui.html`<div class="dialog-actions">
    ${app.views.button(app, app.labels.cancel, "close", null, "secondary")}
    ${app.views.button(app, app.labels.save, "save", null, "primary")}
  </div>`);
  input.focus();
}

export function confirmation(app, dialog, type) {
  dialog.append(app.ui.html`
    <p class="dialog-description">${app.labels[type + "Description"]}</p>
    <div class="dialog-actions">
      ${app.views.button(app, app.labels.cancel, "close", null, "secondary")}
      ${app.views.button(app, app.labels[type], `confirm-${type}`, null, type === "delete" ? "danger" : "primary")}
    </div>`);
}

export function reactionDetails(app) {
  return app.ui.html`<div class="reaction-details">
    <div class="palette" aria-label="${app.labels.reaction}"></div>
    <p class="muted">${app.labels.noReactions}</p>
    <div class="reaction-groups"></div>
  </div>`;
}

export function reactionGroup(emoji, app) {
  return app.ui.html`<section class="reaction-group" data-emoji="${emoji}"><h3></h3><ul></ul></section>`;
}

export function reactionUser(user, identity, app) {
  return app.ui.html`<li data-identity="${identity}"><span>${user.name}</span><small>${identity}</small></li>`;
}
