// Content script: reads the focused prompt box, renders the result panel in a Shadow DOM
// so site CSS cannot break it, and only touches the box when the person accepts.

import { findEditableRoot, readEditableText, replaceEditableText } from "./editable.ts";
import { errorPanelModel, loadingPanelModel } from "./panelModel.ts";
import type { PanelModel } from "./panelModel.ts";
import { additionTag, detectLang, labelsFor, privacyLine } from "./panelText.ts";
import type { Lang, Labels } from "./panelText.ts";
import { PANEL_MARGIN, panelWidthFor, placePanel } from "./placement.ts";
import {
  compositionEnded,
  compositionStarted,
  hasDraftChanged,
  holdsExactly,
  holdsRewrite,
  isAcceptKey,
  isImeKey,
} from "./safety.ts";
import type { CompositionState } from "./safety.ts";
import { hostFromBaseUrl, loadSettings } from "./settings.ts";

const LOADED_FLAG = "__seizeYourAttentionLoaded";
const HOST_ID = "seize-your-attention-root";
const UNDO_WINDOW_MS = 10000;
const UNCHANGED_VISIBLE_MS = 2000;
const TOAST_VISIBLE_MS = 3000;

/** Why the panel is offering the rewrite for copying instead of writing it back. */
type FallbackReason = "draft-changed" | "blocked" | "gone";

interface Ui {
  host: HTMLElement;
  shadow: ShadowRoot;
  panel: HTMLElement;
  toast: HTMLElement;
}

interface PendingRead {
  requestId: string;
  target: HTMLElement;
  text: string;
  lang: Lang;
}

interface UndoState {
  target: HTMLElement;
  original: string;
  rewritten: string;
  expiresAt: number;
  timer: number;
  lang: Lang;
}

let ui: Ui | null = null;
let lastEditable: HTMLElement | null = null;
let pending: PendingRead | null = null;
let currentModel: PanelModel | null = null;
let fallbackReason: FallbackReason | null = null;
let composition: CompositionState = compositionEnded();
let lang: Lang = "en";
let closeTimer: number | null = null;
let reposition: (() => void) | null = null;
let undo: UndoState | null = null;
let toastTimer: number | null = null;
let apiHost = "";
let privacyEl: HTMLElement | null = null;

const loadWindow = window as Window & { [LOADED_FLAG]?: boolean };
if (loadWindow[LOADED_FLAG] !== true) {
  loadWindow[LOADED_FLAG] = true;
  start();
}

function start(): void {
  document.addEventListener("focusin", onFocusIn, true);
  document.addEventListener("keydown", onKeyDown, true);
  // Document-level so a site that swaps the editor element out cannot leave us deaf to a
  // composition; the box we would write to is always somewhere below this listener.
  document.addEventListener("compositionstart", onCompositionStart, true);
  document.addEventListener("compositionend", onCompositionEnd, true);
  chrome.runtime.onMessage.addListener(onMessage);
  refreshApiHost();
}

function onFocusIn(event: FocusEvent): void {
  const root = findEditableRoot(event.target as Element | null) as HTMLElement | null;
  if (root !== null) lastEditable = root;
}

function onCompositionStart(): void {
  composition = compositionStarted();
}

function onCompositionEnd(): void {
  composition = compositionEnded();
}

function onMessage(
  message: unknown,
  _sender: chrome.runtime.MessageSender,
  sendResponse: (response?: unknown) => void,
): boolean | undefined {
  if (!isRecord(message)) return undefined;

  if (message.type === "sya:read") {
    sendResponse(handleRead(typeof message.requestId === "string" ? message.requestId : ""));
    return undefined;
  }

  if (message.type === "sya:show" && isPanelModel(message.model)) {
    handleShow(typeof message.requestId === "string" ? message.requestId : "", message.model);
  }
  return undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isPanelModel(value: unknown): value is PanelModel {
  return (
    isRecord(value) &&
    typeof value.status === "string" &&
    typeof value.rewritten === "string" &&
    typeof value.message === "string" &&
    Array.isArray(value.additions)
  );
}

function deepActiveElement(): Element | null {
  let active: Element | null = document.activeElement;
  while (active !== null && active.shadowRoot !== null && active.shadowRoot.activeElement !== null) {
    active = active.shadowRoot.activeElement;
  }
  return active;
}

function handleRead(requestId: string): { ok: boolean; text?: string } {
  const activeRoot = findEditableRoot(deepActiveElement() as Element | null) as HTMLElement | null;
  const fallback = lastEditable !== null && lastEditable.isConnected ? lastEditable : null;
  const target = activeRoot ?? fallback;

  composition = compositionEnded();
  refreshApiHost();

  if (target === null) {
    pending = null;
    showPanel(null, errorPanelModel("Click into a text box first, then press the shortcut again."));
    return { ok: false };
  }

  lastEditable = target;
  const text = readEditableText(target);
  pending = { requestId, target, text, lang: detectLang(text) };
  lang = pending.lang;

  if (text.trim() === "") {
    showPanel(target, errorPanelModel("The box is empty — type your rough prompt first."));
    return { ok: false };
  }

  showPanel(target, loadingPanelModel());
  return { ok: true, text };
}

function handleShow(requestId: string, model: PanelModel): void {
  // A newer press or an Esc has moved on; ignore stale results.
  if (pending === null || pending.requestId !== requestId) return;

  const target = pending.target;
  if (!target.isConnected) {
    pending = null;
    showPanel(null, errorPanelModel("The text box is gone. Click into it and press the shortcut again."));
    return;
  }

  showPanel(target, model);
}

function showPanel(target: HTMLElement | null, model: PanelModel, reason: FallbackReason | null = null): void {
  const root = ensureUi();
  cancelCloseTimer();
  currentModel = model;
  fallbackReason = reason;
  render(root, model, reason);
  root.panel.hidden = false;
  trackPosition(target);

  if (model.status === "unchanged" && reason === null) {
    closeTimer = window.setTimeout(() => closePanel(), UNCHANGED_VISIBLE_MS);
  }
}

function closePanel(): void {
  cancelCloseTimer();
  stopPositionTracking();
  currentModel = null;
  fallbackReason = null;
  pending = null;
  if (ui !== null) {
    ui.panel.hidden = true;
    clear(ui.panel);
  }
}

function cancelCloseTimer(): void {
  if (closeTimer !== null) {
    window.clearTimeout(closeTimer);
    closeTimer = null;
  }
}

function acceptRewrite(): void {
  const target = pending?.target ?? null;
  const draft = pending?.text ?? "";
  const model = currentModel;
  if (target === null || model === null || model.status !== "ready") return;

  if (!target.isConnected) {
    showPanel(null, model, "gone");
    return;
  }

  if (hasDraftChanged(draft, readEditableText(target))) {
    showPanel(target, model, "draft-changed");
    return;
  }

  const written =
    replaceEditableText(target, model.rewritten) &&
    holdsRewrite(readEditableText(target), model.rewritten);
  if (!written) {
    showPanel(target, model, "blocked");
    return;
  }

  closePanel();
  startUndo(target, draft, model.rewritten);
}

function startUndo(target: HTMLElement, original: string, rewritten: string): void {
  clearUndo();
  const timer = window.setTimeout(() => clearUndo(), UNDO_WINDOW_MS);
  undo = { target, original, rewritten, expiresAt: Date.now() + UNDO_WINDOW_MS, timer, lang };
  showToast(labelsFor(lang).replaced, true);
}

function clearUndo(): void {
  if (undo !== null) {
    window.clearTimeout(undo.timer);
    undo = null;
  }
  hideToast();
}

function performUndo(): void {
  const active = undo;
  if (active === null) return;
  const labels = labelsFor(active.lang);

  if (Date.now() > active.expiresAt || !active.target.isConnected) {
    clearUndo();
    return;
  }

  if (!holdsExactly(readEditableText(active.target), active.rewritten)) {
    clearUndo();
    showToast(labels.keptEdits, false);
    return;
  }

  replaceEditableText(active.target, active.original);
  clearUndo();
  showToast(labels.restored, false);
}

function isUndoKey(event: KeyboardEvent): boolean {
  return (
    (event.ctrlKey || event.metaKey) &&
    !event.altKey &&
    !event.shiftKey &&
    event.key.toLowerCase() === "z"
  );
}

function onKeyDown(event: KeyboardEvent): void {
  if (undo !== null && isUndoKey(event) && Date.now() <= undo.expiresAt && isInsideUndoTarget(event)) {
    const active = undo;
    // Only take over Ctrl+Z while the box still holds our rewrite; otherwise the person has
    // typed since, and their own undo history is what they meant.
    if (active.target.isConnected && holdsExactly(readEditableText(active.target), active.rewritten)) {
      event.preventDefault();
      event.stopPropagation();
      performUndo();
    } else {
      clearUndo();
      showToast(labelsFor(active.lang).keptEdits, false);
    }
    return;
  }

  if (ui === null || ui.panel.hidden || currentModel === null) return;

  if (event.key === "Escape") {
    event.preventDefault();
    event.stopPropagation();
    closePanel();
    return;
  }

  if (!isAcceptKey(event)) return;

  // While an input method is composing, Enter and Tab are how the person picks a candidate.
  // Never accept, and never let the key through as a send action on the site either.
  if (isImeKey(event, composition)) {
    event.preventDefault();
    event.stopPropagation();
    return;
  }

  if (fallbackReason !== null) {
    event.preventDefault();
    event.stopPropagation();
    return;
  }

  if (currentModel.status === "ready") {
    event.preventDefault();
    event.stopPropagation();
    acceptRewrite();
    return;
  }

  if (currentModel.status === "loading") {
    // Swallow Enter/Tab so the rough prompt can never be sent mid-rewrite.
    event.preventDefault();
    event.stopPropagation();
    return;
  }

  event.preventDefault();
  event.stopPropagation();
  closePanel();
}

function isInsideUndoTarget(event: KeyboardEvent): boolean {
  if (undo === null) return false;
  if (event.composedPath().includes(undo.target)) return true;
  const active = deepActiveElement();
  return active !== null && (active === undo.target || undo.target.contains(active));
}

function ensureUi(): Ui {
  if (ui !== null) return ui;

  const existing = document.getElementById(HOST_ID);
  if (existing !== null) existing.remove();

  const host = document.createElement("div");
  host.id = HOST_ID;
  host.style.position = "fixed";
  host.style.left = "0";
  host.style.top = "0";
  host.style.zIndex = "2147483647";

  const shadow = host.attachShadow({ mode: "open" });

  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = chrome.runtime.getURL("panel.css");
  shadow.appendChild(link);

  const panel = document.createElement("div");
  panel.className = "sya-panel";
  panel.hidden = true;
  shadow.appendChild(panel);

  const toast = document.createElement("div");
  toast.className = "sya-toast";
  toast.hidden = true;
  shadow.appendChild(toast);

  document.documentElement.appendChild(host);
  ui = { host, shadow, panel, toast };
  return ui;
}

function trackPosition(target: HTMLElement | null): void {
  stopPositionTracking();
  const update = (): void => positionPanel(target);
  reposition = update;
  window.addEventListener("scroll", update, true);
  window.addEventListener("resize", update);
  update();
}

function stopPositionTracking(): void {
  if (reposition === null) return;
  window.removeEventListener("scroll", reposition, true);
  window.removeEventListener("resize", reposition);
  reposition = null;
}

function positionPanel(target: HTMLElement | null): void {
  if (ui === null || ui.panel.hidden) return;
  const width = panelWidthFor(window.innerWidth);
  ui.panel.style.width = `${width}px`;

  const height = ui.panel.offsetHeight;
  if (target === null || !target.isConnected) {
    ui.panel.style.left = `${Math.max(PANEL_MARGIN, (window.innerWidth - width) / 2)}px`;
    ui.panel.style.top = `${Math.max(PANEL_MARGIN, (window.innerHeight - height) / 3)}px`;
    ui.panel.dataset.placement = "center";
    return;
  }

  const rect = target.getBoundingClientRect();
  const placement = placePanel({
    target: { top: rect.top, bottom: rect.bottom, left: rect.left },
    panelWidth: width,
    panelHeight: height,
    viewportWidth: window.innerWidth,
    viewportHeight: window.innerHeight,
  });
  ui.panel.style.left = `${placement.left}px`;
  ui.panel.style.top = `${placement.top}px`;
  ui.panel.dataset.placement = placement.above ? "above" : "below";
}

function refreshApiHost(): void {
  void loadSettings()
    .then((settings) => {
      const host = hostFromBaseUrl(settings.baseUrl);
      if (host === apiHost) return;
      apiHost = host;
      if (privacyEl !== null && privacyEl.isConnected) privacyEl.textContent = privacyLine(apiHost);
    })
    .catch(() => undefined);
}

function render(root: Ui, model: PanelModel, reason: FallbackReason | null): void {
  clear(root.panel);
  privacyEl = null;
  const labels = labelsFor(lang);
  root.panel.className = `sya-panel sya-panel--${model.status}`;

  const header = document.createElement("div");
  header.className = "sya-header";
  const brand = document.createElement("span");
  brand.className = "sya-brand";
  brand.textContent = "Seize Your Attention";
  header.appendChild(brand);
  root.panel.appendChild(header);

  if (model.status === "loading") {
    const status = document.createElement("div");
    status.className = "sya-status sya-status--loading";
    const dots = document.createElement("span");
    dots.className = "sya-dots";
    dots.textContent = "···";
    const label = document.createElement("span");
    label.textContent = labels.rewriting;
    status.append(dots, label);
    root.panel.appendChild(status);
    root.panel.appendChild(footer([dismissButton(labels)], labels.dismissHint));
    return;
  }

  if (model.status === "error") {
    const error = document.createElement("div");
    error.className = "sya-error";
    error.textContent = model.message;
    root.panel.appendChild(error);

    const buttons: HTMLElement[] = [];
    if (model.showSettingsLink) {
      buttons.push(
        button(labels.openSettings, "sya-btn sya-btn-primary", () => {
          void chrome.runtime.sendMessage({ type: "sya:open-options" }).catch(() => undefined);
        }),
      );
    }
    buttons.push(dismissButton(labels));
    root.panel.appendChild(footer(buttons, labels.dismissHint));
    return;
  }

  if (model.status === "unchanged") {
    const status = document.createElement("div");
    status.className = "sya-status";
    status.textContent = labels.unchanged;
    root.panel.appendChild(status);
    return;
  }

  if (reason !== null) root.panel.appendChild(notice(reason, labels));

  const rewritten = document.createElement("div");
  rewritten.className = "sya-rewritten";
  rewritten.textContent = model.rewritten;
  root.panel.appendChild(rewritten);

  if (model.additions.length > 0) {
    const sectionTitle = document.createElement("div");
    sectionTitle.className = "sya-section-title";
    sectionTitle.textContent = labels.additionsTitle;
    root.panel.appendChild(sectionTitle);

    const list = document.createElement("ul");
    list.className = "sya-additions";
    for (const addition of model.additions) {
      const item = document.createElement("li");
      item.className = "sya-addition";

      const tag = document.createElement("span");
      tag.className = "sya-tag";
      tag.textContent = additionTag(addition, lang);
      item.appendChild(tag);

      const text = document.createElement("div");
      text.className = "sya-addition-text";
      text.textContent = addition.text;
      item.appendChild(text);

      if (isHttpUrl(addition.sourceUrl)) {
        const link = document.createElement("a");
        link.className = "sya-source";
        link.href = addition.sourceUrl;
        link.target = "_blank";
        link.rel = "noreferrer noopener";
        link.textContent = addition.sourceName !== "" ? addition.sourceName : "source";
        item.appendChild(link);
      }

      list.appendChild(item);
    }
    root.panel.appendChild(list);
  }

  if (reason === null) {
    const accept = button(labels.accept, "sya-btn sya-btn-primary", acceptRewrite);
    root.panel.appendChild(footer([accept, dismissButton(labels)], labels.acceptHint));
    return;
  }

  const copy = button(labels.copy, "sya-btn sya-btn-primary", () => {
    void copyRewrite(model.rewritten, copy);
  });
  root.panel.appendChild(footer([copy, dismissButton(labels)], labels.copyHint));
}

function notice(reason: FallbackReason, labels: Labels): HTMLElement {
  const container = document.createElement("div");
  container.className = "sya-notice";

  const line = document.createElement("p");
  line.className = "sya-notice-line";
  line.textContent =
    reason === "draft-changed"
      ? labels.draftChanged
      : reason === "blocked"
        ? labels.blocked
        : labels.boxGone;
  container.appendChild(line);

  const noteText =
    reason === "draft-changed"
      ? labels.draftChangedNote
      : reason === "blocked"
        ? labels.blockedNote
        : labels.boxGoneNote;
  if (noteText !== "") {
    const note = document.createElement("p");
    note.className = "sya-notice-note";
    note.textContent = noteText;
    container.appendChild(note);
  }
  return container;
}

function footer(buttons: HTMLElement[], hint: string): HTMLElement {
  const container = document.createElement("div");
  container.className = "sya-footer";

  const row = document.createElement("div");
  row.className = "sya-footer-row";

  const actions = document.createElement("div");
  actions.className = "sya-actions";
  for (const action of buttons) actions.appendChild(action);
  row.appendChild(actions);

  if (hint !== "") {
    const hintEl = document.createElement("div");
    hintEl.className = "sya-hint";
    hintEl.textContent = hint;
    row.appendChild(hintEl);
  }
  container.appendChild(row);

  const privacy = document.createElement("div");
  privacy.className = "sya-privacy";
  privacy.textContent = privacyLine(apiHost);
  privacyEl = privacy;
  container.appendChild(privacy);

  return container;
}

function button(label: string, className: string, onClick: () => void): HTMLButtonElement {
  const element = document.createElement("button");
  element.type = "button";
  element.className = className;
  element.textContent = label;
  element.addEventListener("click", (event) => {
    event.preventDefault();
    onClick();
  });
  return element;
}

function dismissButton(labels: Labels): HTMLButtonElement {
  return button(labels.dismiss, "sya-btn", closePanel);
}

async function copyRewrite(text: string, buttonEl: HTMLButtonElement): Promise<void> {
  const labels = labelsFor(lang);
  const copied = await copyText(text);
  buttonEl.textContent = copied ? labels.copied : labels.copyFailed;
  if (copied) buttonEl.disabled = true;
}

async function copyText(text: string): Promise<boolean> {
  try {
    if (typeof navigator.clipboard?.writeText === "function") {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to the selection-based copy below.
  }
  return copyViaSelection(text);
}

// The temporary field lives in our own shadow root so it never becomes the "last editable"
// the next shortcut press reads, and focus goes straight back where it was.
function copyViaSelection(text: string): boolean {
  const root = ensureUi();
  const previous = deepActiveElement() as HTMLElement | null;

  const field = document.createElement("textarea");
  field.value = text;
  field.setAttribute("readonly", "true");
  field.style.position = "fixed";
  field.style.top = "0";
  field.style.left = "0";
  field.style.opacity = "0";
  field.style.pointerEvents = "none";
  root.shadow.appendChild(field);
  field.focus();
  field.select();

  const copied = document.execCommand("copy");
  field.remove();
  previous?.focus?.();
  return copied;
}

function showToast(message: string, offerUndo: boolean): void {
  const root = ensureUi();
  hideToast();

  const text = document.createElement("span");
  text.className = "sya-toast-text";
  text.textContent = message;
  root.toast.appendChild(text);

  if (offerUndo) {
    root.toast.appendChild(button(labelsFor(lang).undo, "sya-toast-undo", performUndo));
  }

  root.toast.hidden = false;
  if (!offerUndo) {
    toastTimer = window.setTimeout(() => {
      toastTimer = null;
      root.toast.hidden = true;
    }, TOAST_VISIBLE_MS);
  }
}

function hideToast(): void {
  if (toastTimer !== null) {
    window.clearTimeout(toastTimer);
    toastTimer = null;
  }
  if (ui !== null) {
    ui.toast.hidden = true;
    clear(ui.toast);
  }
}

function clear(element: Element): void {
  while (element.firstChild !== null) element.removeChild(element.firstChild);
}

function isHttpUrl(value: string): boolean {
  return /^https?:\/\//i.test(value);
}
