// Content script: reads the focused prompt box, renders the result panel in a Shadow DOM
// so site CSS cannot break it, and only touches the box when the person accepts.

import { findEditableRoot, readEditableText, replaceEditableText } from "./editable.ts";
import type { EditableCandidate } from "./editable.ts";
import { errorPanelModel, loadingPanelModel } from "./panelModel.ts";
import type { PanelModel } from "./panelModel.ts";

const LOADED_FLAG = "__seizeYourAttentionLoaded";
const HOST_ID = "seize-your-attention-root";
const UNDO_WINDOW_MS = 10000;
const UNCHANGED_VISIBLE_MS = 2000;
const TOAST_VISIBLE_MS = 3000;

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
}

let ui: Ui | null = null;
let lastEditable: HTMLElement | null = null;
let pending: PendingRead | null = null;
let currentModel: PanelModel | null = null;
let closeTimer: number | null = null;
let reposition: (() => void) | null = null;
let undo: { target: HTMLElement; original: string; expiresAt: number; timer: number } | null = null;
let toastTimer: number | null = null;

const loadWindow = window as Window & { [LOADED_FLAG]?: boolean };
if (loadWindow[LOADED_FLAG] !== true) {
  loadWindow[LOADED_FLAG] = true;
  start();
}

function start(): void {
  document.addEventListener("focusin", onFocusIn, true);
  document.addEventListener("keydown", onKeyDown, true);
  chrome.runtime.onMessage.addListener(onMessage);
}

function onFocusIn(event: FocusEvent): void {
  const root = findEditableRoot(event.target as Element | null) as HTMLElement | null;
  if (root !== null) lastEditable = root;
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

  if (target === null) {
    pending = null;
    showPanel(null, errorPanelModel("Click into a text box first, then press the shortcut again."));
    return { ok: false };
  }

  lastEditable = target;
  const text = readEditableText(target);
  pending = { requestId, target, text };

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

function showPanel(target: HTMLElement | null, model: PanelModel): void {
  const root = ensureUi();
  cancelCloseTimer();
  currentModel = model;
  render(root, model);
  root.panel.hidden = false;
  trackPosition(target);

  if (model.status === "unchanged") {
    closeTimer = window.setTimeout(() => closePanel(), UNCHANGED_VISIBLE_MS);
  }
}

function closePanel(): void {
  cancelCloseTimer();
  stopPositionTracking();
  currentModel = null;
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
  const original = pending?.text ?? "";
  const model = currentModel;
  if (target === null || model === null || model.status !== "ready") return;
  if (!target.isConnected) {
    closePanel();
    return;
  }
  if (!replaceEditableText(target, model.rewritten)) return;
  closePanel();
  startUndo(target, original);
}

function startUndo(target: HTMLElement, original: string): void {
  clearUndo();
  const timer = window.setTimeout(() => clearUndo(), UNDO_WINDOW_MS);
  undo = { target, original, expiresAt: Date.now() + UNDO_WINDOW_MS, timer };
  showToast("Prompt replaced.", true);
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
  if (Date.now() > active.expiresAt) {
    clearUndo();
    return;
  }
  if (active.target.isConnected) replaceEditableText(active.target, active.original);
  clearUndo();
  showToast("Original prompt restored.", false);
}

function onKeyDown(event: KeyboardEvent): void {
  if (
    undo !== null &&
    (event.ctrlKey || event.metaKey) &&
    !event.altKey &&
    !event.shiftKey &&
    event.key.toLowerCase() === "z" &&
    Date.now() <= undo.expiresAt &&
    isInsideUndoTarget(event)
  ) {
    event.preventDefault();
    event.stopPropagation();
    performUndo();
    return;
  }

  if (ui === null || ui.panel.hidden || currentModel === null) return;

  if (event.key === "Escape") {
    event.preventDefault();
    event.stopPropagation();
    closePanel();
    return;
  }

  const acceptKey =
    (event.key === "Enter" || event.key === "Tab") &&
    !event.shiftKey &&
    !event.altKey &&
    !event.ctrlKey &&
    !event.metaKey;
  if (!acceptKey) return;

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
  const margin = 10;
  const width = Math.min(440, Math.max(280, window.innerWidth - margin * 2));
  ui.panel.style.width = `${width}px`;

  const height = ui.panel.offsetHeight;
  if (target === null || !target.isConnected) {
    ui.panel.style.left = `${Math.max(margin, (window.innerWidth - width) / 2)}px`;
    ui.panel.style.top = `${Math.max(margin, (window.innerHeight - height) / 3)}px`;
    return;
  }

  const rect = target.getBoundingClientRect();
  const left = Math.min(Math.max(margin, rect.left), Math.max(margin, window.innerWidth - width - margin));
  let top = rect.top - height - margin;
  if (top < margin) {
    top = Math.min(rect.bottom + margin, Math.max(margin, window.innerHeight - height - margin));
  }
  ui.panel.style.left = `${left}px`;
  ui.panel.style.top = `${top}px`;
}

function render(root: Ui, model: PanelModel): void {
  clear(root.panel);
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
    label.textContent = model.message;
    status.append(dots, label);
    root.panel.appendChild(status);
    root.panel.appendChild(footer([dismissButton()], "Esc to dismiss"));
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
        button("Open settings", "sya-btn sya-btn-primary", () => {
          void chrome.runtime.sendMessage({ type: "sya:open-options" }).catch(() => undefined);
        }),
      );
    }
    buttons.push(dismissButton());
    root.panel.appendChild(footer(buttons, "Esc to dismiss"));
    return;
  }

  if (model.status === "unchanged") {
    const status = document.createElement("div");
    status.className = "sya-status";
    status.textContent = model.message;
    root.panel.appendChild(status);
    return;
  }

  const rewritten = document.createElement("div");
  rewritten.className = "sya-rewritten";
  rewritten.textContent = model.rewritten;
  root.panel.appendChild(rewritten);

  if (model.additions.length > 0) {
    const sectionTitle = document.createElement("div");
    sectionTitle.className = "sya-section-title";
    sectionTitle.textContent = "What was added and why";
    root.panel.appendChild(sectionTitle);

    const list = document.createElement("ul");
    list.className = "sya-additions";
    for (const addition of model.additions) {
      const item = document.createElement("li");
      item.className = "sya-addition";

      const text = document.createElement("div");
      text.className = "sya-addition-text";
      text.textContent = addition.text;
      item.appendChild(text);

      const meta = document.createElement("div");
      meta.className = "sya-card-meta";

      const cardLabel = document.createElement("span");
      cardLabel.className = "sya-card-title";
      cardLabel.textContent =
        addition.titleZh !== "" ? `${addition.titleZh} · ${addition.title}` : addition.title;
      meta.appendChild(cardLabel);

      if (isHttpUrl(addition.sourceUrl)) {
        const link = document.createElement("a");
        link.className = "sya-source";
        link.href = addition.sourceUrl;
        link.target = "_blank";
        link.rel = "noreferrer noopener";
        link.textContent = addition.sourceName !== "" ? addition.sourceName : "source";
        meta.appendChild(link);
      }

      item.appendChild(meta);
      list.appendChild(item);
    }
    root.panel.appendChild(list);
  }

  const accept = button("Accept", "sya-btn sya-btn-primary", acceptRewrite);
  root.panel.appendChild(footer([accept, dismissButton()], "Enter / Tab to accept · Esc to dismiss"));
}

function footer(buttons: HTMLElement[], hint: string): HTMLElement {
  const container = document.createElement("div");
  container.className = "sya-footer";

  const actions = document.createElement("div");
  actions.className = "sya-actions";
  for (const action of buttons) actions.appendChild(action);
  container.appendChild(actions);

  if (hint !== "") {
    const hintEl = document.createElement("div");
    hintEl.className = "sya-hint";
    hintEl.textContent = hint;
    container.appendChild(hintEl);
  }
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

function dismissButton(): HTMLButtonElement {
  return button("Dismiss", "sya-btn", closePanel);
}

function showToast(message: string, offerUndo: boolean): void {
  const root = ensureUi();
  hideToast();

  const text = document.createElement("span");
  text.className = "sya-toast-text";
  text.textContent = message;
  root.toast.appendChild(text);

  if (offerUndo) {
    root.toast.appendChild(button("Undo", "sya-toast-undo", performUndo));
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
