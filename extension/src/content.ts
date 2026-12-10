// Content script: reads the focused prompt box, renders the result panel in a Shadow DOM
// so site CSS cannot break it, and only touches the box when the person accepts.

import {
  appendedSuffix,
  findEditableRoot,
  insertEditableText,
  isSensitiveTarget,
  kindOf,
  readEditableText,
  removeAppendedRun,
  replaceEditableText,
} from "./editable.ts";
import type { AppendedRun } from "./editable.ts";
import {
  elicitKeyAction,
  emptyAnswers,
  loadingElicitModel,
  preview,
  setText,
  toggleChoice,
} from "./elicitPanel.ts";
import type { Answers, ElicitPanelModel, ElicitQuestionView } from "./elicitPanel.ts";
import { backgroundColor, pageTheme } from "./pageTheme.ts";
import { errorPanelModel, loadingPanelModel } from "./panelModel.ts";
import type { PanelModel } from "./panelModel.ts";
import { additionTag, detectLang, labelsFor, localizedError, privacyLine } from "./panelText.ts";
import type { Lang, Labels } from "./panelText.ts";
import { PANEL_MARGIN, panelWidthFor, placePanel } from "./placement.ts";
import { isReadPayload } from "./readPayload.ts";
import type { ReadPayload } from "./readPayload.ts";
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
import type { Mode } from "./settings.ts";

const LOADED_FLAG = "__seizeYourAttentionLoaded";
const HOST_ID = "seize-your-attention-root";
const UNDO_WINDOW_MS = 10000;
const UNCHANGED_VISIBLE_MS = 3200;
const TOAST_VISIBLE_MS = 3000;
const LAST_EDITABLE_TTL_MS = 30000;

/** Why the panel is offering the composed prompt for copying instead of writing it back. */
type FallbackReason = "draft-changed" | "blocked" | "gone";

type ShowModel = PanelModel | ElicitPanelModel;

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

interface UndoState {
  target: HTMLElement;
  original: string;
  rewritten: string;
  originalHtml: string | null;
  rewrittenHtml: string | null;
  appended: { node: AppendedRun; text: string } | null;
  /** Native undo steps that take our write back (2 when the append also cleared formatting). */
  undoSteps: number;
  expiresAt: number;
  timer: number;
  lang: Lang;
}

interface QuestionRefs {
  block: HTMLElement;
  chips: Map<string, HTMLButtonElement>;
}

interface ElicitRefs {
  questions: Map<string, QuestionRefs>;
  preview: HTMLElement | null;
}

interface WriteBack {
  /** replace = rewrite mode; append = ask mode (never touches the existing nodes). */
  kind: "replace" | "append";
  payload: string;
  expected: string;
  model: ShowModel;
  asked: boolean;
}

let ui: Ui | null = null;
let lastEditable: HTMLElement | null = null;
let lastEditableAt = 0;
let pending: PendingRead | null = null;
let current: ShowModel | null = null;
let fallbackReason: FallbackReason | null = null;
let composition: CompositionState = compositionEnded();
let lang: Lang = /^zh/i.test(navigator.language) ? "zh" : "en";
let mode: Mode = "ask";
let answers: Answers = {};
let refs: ElicitRefs | null = null;
let closeTimer: number | null = null;
let stopTracking: (() => void) | null = null;
let undo: UndoState | null = null;
let toastTimer: number | null = null;
let apiHost = "";
let privacyEl: HTMLElement | null = null;
/** The side of the box the open panel sits on. Kept while it is open, so it never jumps over the box as it grows. */
let panelSide: "above" | "below" | null = null;
let mockOn = false;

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
}

function onFocusIn(event: FocusEvent): void {
  const root = findEditableRoot(event.target as Element | null) as HTMLElement | null;
  if (root === null) return;
  if (ui !== null && (root === ui.host || ui.host.contains(root))) return;
  lastEditable = root;
  lastEditableAt = Date.now();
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
    if (isReadPayload(message.settings)) applyReadPayload(message.settings);
    sendResponse(handleRead(typeof message.requestId === "string" ? message.requestId : ""));
    return undefined;
  }

  if (message.type === "sya:show" && isShowModel(message.model)) {
    handleShow(typeof message.requestId === "string" ? message.requestId : "", message.model);
  }
  return undefined;
}

function applyReadPayload(payload: ReadPayload): void {
  mode = payload.mode;
  apiHost = payload.apiHost;
  mockOn = payload.mock;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isShowModel(value: unknown): value is ShowModel {
  if (!isRecord(value) || typeof value.status !== "string") return false;
  if (value.mode === "elicit") {
    return typeof value.original === "string" && Array.isArray(value.questions);
  }
  return (
    value.mode === "rewrite" &&
    typeof value.rewritten === "string" &&
    typeof value.message === "string" &&
    Array.isArray(value.additions)
  );
}

function isElicit(model: ShowModel): model is ElicitPanelModel {
  return model.mode === "elicit";
}

function deepActiveElement(): Element | null {
  let active: Element | null = document.activeElement;
  while (active !== null && active.shadowRoot !== null && active.shadowRoot.activeElement !== null) {
    active = active.shadowRoot.activeElement;
  }
  return active;
}

function handleRead(requestId: string): { ok: boolean; text?: string } {
  // A second press while the questions are open must never harvest the panel's own
  // half-typed answer and wipe every answer already given.
  if (pending !== null && current !== null && isElicit(current) && current.status === "questions") {
    return { ok: false };
  }

  composition = compositionEnded();

  const active = deepActiveElement();
  if (isSensitiveTarget(active as Element | null)) {
    pending = null;
    showPanel(null, errorPanelModel(labelsFor("en").privateField));
    return { ok: false };
  }

  const activeInPanel =
    ui !== null && active !== null && (active === ui.host || ui.host.contains(active));
  const activeRoot = activeInPanel
    ? null
    : (findEditableRoot(active as Element | null) as HTMLElement | null);

  const previous = pending?.target ?? null;
  const remembered = previous !== null && previous.isConnected && kindOf(previous) !== null
    ? previous
    : lastEditable !== null &&
        lastEditable.isConnected &&
        kindOf(lastEditable) !== null &&
        Date.now() - lastEditableAt <= LAST_EDITABLE_TTL_MS
      ? lastEditable
      : null;
  const target = activeRoot ?? remembered;

  if (target === null) {
    pending = null;
    lastEditable = null;
    showPanel(null, errorPanelModel(labelsFor("en").noTextTarget));
    return { ok: false };
  }

  lastEditable = target;
  lastEditableAt = Date.now();
  const text = readEditableText(target);
  if (text.trim() !== "") lang = detectLang(text);
  pending = { requestId, target, text };
  answers = {};

  if (text.trim() === "") {
    showPanel(target, errorPanelModel(labelsFor("en").emptyBox));
    return { ok: false };
  }

  waitStartedAt = 0;
  showPanel(target, mode === "rewrite" ? loadingPanelModel() : loadingElicitModel(text));
  return { ok: true, text };
}

function handleShow(requestId: string, model: ShowModel): void {
  // A newer press or an Esc has moved on; ignore stale results.
  if (pending === null || pending.requestId !== requestId) return;

  const target = pending.target;
  if (!target.isConnected) {
    pending = null;
    showPanel(null, errorPanelModel(labelsFor("en").targetGone));
    return;
  }

  if (isElicit(model)) answers = emptyAnswers(model.questions);
  showPanel(target, model);
}

function showPanel(target: HTMLElement | null, model: ShowModel, reason: FallbackReason | null = null): void {
  const root = ensureUi();
  cancelCloseTimer();
  const hadFocus = root.panel.contains(deepActiveElement());
  if (root.panel.hidden) panelSide = null; // a fresh panel picks its side again; an open one keeps it
  current = model;
  fallbackReason = reason;
  root.host.dataset.theme = pageTheme(target);
  render(root, model, reason);
  root.panel.hidden = false;
  trackPosition(target);
  // Re-rendering removes the focused button; put focus back on the panel, never the page.
  if (hadFocus && !root.panel.contains(deepActiveElement())) focusFirst();

  if (reason === null && (model.status === "unchanged" || model.status === "clear")) {
    closeTimer = window.setTimeout(() => closePanel(), UNCHANGED_VISIBLE_MS);
    // Reading it with the pointer on it: hold; leaving: close a little later.
    root.panel.onmouseenter = () => cancelCloseTimer();
    root.panel.onmouseleave = () => {
      cancelCloseTimer();
      closeTimer = window.setTimeout(() => closePanel(), 1600);
    };
  } else {
    root.panel.onmouseenter = null;
    root.panel.onmouseleave = null;
  }
}

function closePanel(): void {
  cancelCloseTimer();
  stopWaitTicker();
  waitStartedAt = 0;
  stopPositionTracking();
  const wasLoading = current !== null && current.status === "loading";
  const requestId = pending?.requestId;
  const returnTo = pending?.target ?? null;
  const hadFocus = ui !== null && ui.panel.contains(deepActiveElement());
  current = null;
  fallbackReason = null;
  pending = null;
  answers = {};
  refs = null;
  if (ui !== null) {
    ui.panel.hidden = true;
    clear(ui.panel);
  }
  if (wasLoading && requestId !== undefined) cancelRequest(requestId);
  if (hadFocus && returnTo !== null && returnTo.isConnected) returnTo.focus();
}

function cancelRequest(requestId: string): void {
  void chrome.runtime.sendMessage({ type: "sya:cancel", requestId }).catch(() => undefined);
}

function cancelCloseTimer(): void {
  if (closeTimer !== null) {
    window.clearTimeout(closeTimer);
    closeTimer = null;
  }
}

function acceptRewrite(): void {
  const model = current;
  if (model === null || isElicit(model) || model.status !== "ready") return;
  void writeBack({
    kind: "replace",
    payload: model.rewritten,
    expected: model.rewritten,
    model,
    asked: false,
  });
}

function insertComposed(): void {
  const model = current;
  if (model === null || !isElicit(model) || model.status !== "questions") return;
  const draft = pending?.text ?? "";
  const composed = composedText(model);
  const suffix = appendedSuffix(composed, draft);
  // Nothing answered: the composed prompt is the original. A changed draft still needs the
  // copy fallback; an untouched draft is simply closed without writing anything.
  if (suffix === "") {
    const target = pending?.target ?? null;
    if (target !== null && target.isConnected && hasDraftChanged(draft, readEditableText(target))) {
      showPanel(target, model, "draft-changed");
    } else {
      closePanel();
    }
    return;
  }
  // Cannot prove the original is a prefix, so appending safely is impossible.
  if (suffix === null) {
    showPanel(pending?.target ?? null, model, "blocked");
    return;
  }
  void writeBack({ kind: "append", payload: suffix, expected: composed, model, asked: true });
}

// One write-back path for both modes: the box is the person's, so re-check the draft, verify
// what landed (after the editor had a frame to apply it), and fall back to copying rather
// than half-writing — restoring the draft first if the box was changed and left wrong.
async function writeBack(write: WriteBack): Promise<void> {
  const target = pending?.target ?? null;
  const draft = pending?.text ?? "";
  if (target === null) return;

  if (!target.isConnected) {
    showPanel(null, write.model, "gone");
    return;
  }

  if (hasDraftChanged(draft, readEditableText(target))) {
    showPanel(target, write.model, "draft-changed");
    return;
  }

  const originalHtml = kindOf(target) === "contenteditable" ? target.innerHTML : null;
  const result =
    write.kind === "append"
      ? insertEditableText(target, write.payload)
      : replaceEditableText(target, write.payload);
  const ok = result !== false;
  const appended = result instanceof Node ? { node: result, text: write.payload } : null;
  const undoSteps = !ok || appended !== null ? 0 : result === "native-unformatted" ? 2 : 1;
  const landed = await settle(target);

  // A rich editor's innerText puts a line break (or nothing) between the last existing block
  // and the append, so accept those renderings of the same appended text.
  const expected = write.kind === "append" && originalHtml !== null
    ? [`${draft}${write.payload}`, `${draft}\n${write.payload}`]
    : [write.expected];
  if (!ok || !expected.some((text) => holdsRewrite(landed, text))) {
    if (ok && !draftMatches(target, draft, originalHtml, landed)) {
      if (appended !== null) removeAppendedRun(target, appended.node, appended.text);
      else await restoreDraft(target, draft, originalHtml, undoSteps);
    }
    showPanel(target, write.model, "blocked");
    return;
  }

  closePanel();
  startUndo(target, draft, landed, write.asked, originalHtml, appended, undoSteps);
}

function settle(target: HTMLElement): Promise<string> {
  return new Promise((resolve) => {
    const read = (): void => resolve(readEditableText(target));
    const view = target.ownerDocument.defaultView;
    if (view !== null && typeof view.requestAnimationFrame === "function") {
      view.requestAnimationFrame(() => read());
    } else {
      window.setTimeout(read, 0);
    }
  });
}

function draftMatches(target: HTMLElement, draft: string, html: string | null, text = readEditableText(target)): boolean {
  return holdsExactly(text, draft) && (html === null || target.innerHTML === html);
}

async function restoreDraft(target: HTMLElement, draft: string, html: string | null, steps: number): Promise<boolean> {
  target.focus();
  for (let step = 0; step < steps; step += 1) {
    const undone = target.ownerDocument.execCommand("undo");
    if (draftMatches(target, draft, html, await settle(target))) return true;
    if (html !== null && !undone) break;
  }
  if (html === null) replaceEditableText(target, draft);
  return draftMatches(target, draft, html);
}

function startUndo(
  target: HTMLElement,
  original: string,
  rewritten: string,
  asked: boolean,
  originalHtml: string | null,
  appended: UndoState["appended"],
  undoSteps: number,
): void {
  clearUndo();
  const timer = window.setTimeout(() => clearUndo(), UNDO_WINDOW_MS);
  undo = {
    target,
    original,
    rewritten,
    originalHtml,
    rewrittenHtml: originalHtml === null ? null : target.innerHTML,
    appended,
    undoSteps,
    expiresAt: Date.now() + UNDO_WINDOW_MS,
    timer,
    lang,
  };
  const labels = labelsFor(lang);
  showToast(asked ? labels.askReplaced : labels.replaced, true);
}

function clearUndo(): void {
  if (undo !== null) {
    window.clearTimeout(undo.timer);
    undo = null;
  }
  hideToast();
}

async function performUndo(): Promise<void> {
  const active = undo;
  if (active === null) return;
  const labels = labelsFor(active.lang);

  if (Date.now() > active.expiresAt || !active.target.isConnected) {
    clearUndo();
    return;
  }

  clearUndo();
  if (!draftMatches(active.target, active.rewritten, active.rewrittenHtml)) {
    showToast(labels.keptEdits, false);
    return;
  }

  active.target.focus();
  const { target, original, originalHtml, appended, undoSteps } = active;
  if (originalHtml === null) {
    target.ownerDocument.execCommand("undo");
    if (!draftMatches(target, original, null)) replaceEditableText(target, original);
    showToast(draftMatches(target, original, null) ? labels.restored : labels.keptEdits, false);
    return;
  }

  const restored = appended === null
    ? await restoreDraft(target, original, originalHtml, undoSteps)
    : removeAppendedRun(target, appended.node, appended.text) &&
      draftMatches(target, original, originalHtml, await settle(target));
  if (undo === null) showToast(restored ? labels.restored : labels.keptEdits, false);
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
  // The page owns its DOM, but it must not be able to drive our panel with synthetic events.
  if (event.isTrusted === false) return;

  if (undo !== null && isUndoKey(event) && Date.now() <= undo.expiresAt && isInsideUndoTarget(event)) {
    const active = undo;
    const holds = active.target.isConnected && draftMatches(active.target, active.rewritten, active.rewrittenHtml);
    if (holds && active.originalHtml !== null) {
      swallow(event);
      void performUndo();
      return;
    }
    if (holds) {
      clearUndo();
    } else {
      clearUndo();
      showToast(labelsFor(active.lang).keptEdits, false);
    }
    return;
  }

  const model = current;
  if (ui === null || ui.panel.hidden || model === null) return;

  // Plain Enter/Space on a focused panel button or source link activates that button.
  // Modified keys (Ctrl+Enter / Cmd+Enter) still reach the panel's insert action.
  const plainActivation =
    event.key === " " ||
    (event.key === "Enter" && !event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey);
  if (plainActivation && isPanelActivatable(event)) return;

  // While an input method is composing, keys belong to the input method: never close on Esc,
  // never move focus on Tab, never insert. A plain Enter stays swallowed inside the panel.
  if (isImeKey(event, composition)) {
    if (isElicit(model)) {
      if (elicitKeyAction(event, keyContext())?.kind === "hold") swallow(event);
    } else if (isAcceptKey(event)) {
      swallow(event);
    }
    return;
  }

  if (event.key === "Escape") {
    swallow(event);
    closePanel();
    return;
  }

  if (isElicit(model)) {
    onElicitKey(event, model);
    return;
  }

  if (!isAcceptKey(event)) return;

  if (fallbackReason !== null) {
    swallow(event);
    return;
  }

  if (model.status === "ready") {
    swallow(event);
    acceptRewrite();
    return;
  }

  if (model.status === "loading") {
    // Swallow Enter/Tab so the rough prompt can never be sent mid-rewrite.
    swallow(event);
    return;
  }

  swallow(event);
  closePanel();
}

function swallow(event: KeyboardEvent): void {
  event.preventDefault();
  event.stopPropagation();
}

function isPanelActivatable(event: KeyboardEvent): boolean {
  const target = event.composedPath()[0];
  if (ui === null || !(target instanceof Element) || !ui.panel.contains(target)) return false;
  const tag = target.tagName;
  return tag === "BUTTON" || tag === "A";
}

function onElicitKey(event: KeyboardEvent, model: ElicitPanelModel): void {
  const context = keyContext();
  const action = elicitKeyAction(event, context);
  if (action === null) {
    if (model.status === "questions" && !(context.optionCount > 0 && /^[1-4]$/.test(event.key))) {
      typeIntoQuestion(event);
    }
    return;
  }

  event.preventDefault();
  event.stopPropagation();

  if (action.kind === "close") {
    closePanel();
    return;
  }

  if (action.kind === "move") {
    moveFocus(action.direction);
    return;
  }

  if (action.kind === "pick") {
    pickOption(action.index);
    return;
  }

  if (action.kind === "insert") {
    // A composing input method owns Enter; and once we fell back to copying, nothing may write.
    if (isImeKey(event, composition) || fallbackReason !== null) return;
    insertComposed();
  }
  // "hold": a plain Enter stays inside the panel and never inserts.
}

function typeIntoQuestion(event: KeyboardEvent): void {
  if (event.ctrlKey || event.altKey || event.metaKey || !/^.$/u.test(event.key)) return;
  const active = deepActiveElement();
  if (!active?.matches(".sya-question") || !ui?.panel.contains(active)) return;
  const input = active.querySelector<HTMLInputElement>(".sya-input");
  if (input === null) return;

  swallow(event);
  input.focus();
  if (!input.ownerDocument.execCommand("insertText", false, event.key)) {
    input.setRangeText(event.key, input.selectionStart ?? 0, input.selectionEnd ?? 0, "end");
    input.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: event.key }));
  }
}

function keyContext(): { inTextField: boolean; optionCount: number } {
  const active = deepActiveElement();
  if (ui === null || active === null || !ui.panel.contains(active)) {
    return { inTextField: false, optionCount: 0 };
  }
  const tag = active.tagName.toUpperCase();
  const inTextField = tag === "INPUT" || tag === "TEXTAREA";
  return { inTextField, optionCount: focusedQuestion(active)?.options.length ?? 0 };
}

function focusedQuestion(active: Element): ElicitQuestionView | null {
  const model = current;
  if (model === null || !isElicit(model)) return null;
  const block = active.closest("[data-question-id]") as HTMLElement | null;
  const id = block?.dataset.questionId;
  if (id === undefined) return null;
  return model.questions.find((question) => question.id === id) ?? null;
}

function pickOption(index: number): void {
  const active = deepActiveElement();
  if (active === null) return;
  const question = focusedQuestion(active);
  const option = question?.options[index];
  if (question === null || option === undefined) return;
  choose(question.id, option);
}

function choose(id: string, option: string): void {
  answers = toggleChoice(answers, id, option);
  syncQuestion(id);
  refreshPreview();
}

function syncQuestion(id: string): void {
  const questionRefs = refs?.questions.get(id);
  if (questionRefs === undefined) return;
  const state = answers[id];
  for (const [option, chip] of questionRefs.chips) {
    const on = state?.choice === option;
    chip.setAttribute("aria-pressed", String(on));
    chip.classList.toggle("sya-chip--on", on);
  }
}

function refreshPreview(): void {
  const model = current;
  if (model === null || !isElicit(model) || refs?.preview == null) return;
  fillPreview(refs.preview, model);
}

// The person's own words stay quiet; what the answers add is what to read.
function fillPreview(el: HTMLElement, model: ElicitPanelModel): void {
  const text = composedText(model);
  clear(el);
  const head = text.startsWith(model.original) ? model.original : "";
  const own = document.createElement("span");
  own.className = "sya-preview-own";
  own.textContent = head;
  const added = document.createElement("span");
  added.className = "sya-preview-added";
  added.textContent = text.slice(head.length);
  el.append(own, added);
}

function composedText(model: ElicitPanelModel): string {
  return preview(model.original, model.questions, answers);
}

function focusables(): HTMLElement[] {
  if (ui === null) return [];
  return Array.from(ui.panel.querySelectorAll<HTMLElement>("[data-sya-focus]"));
}

function moveFocus(direction: 1 | -1): void {
  const items = focusables();
  if (items.length === 0) return;
  const active = deepActiveElement();
  let index = items.indexOf(active as HTMLElement);
  if (index === -1 && active !== null) index = items.findIndex((item) => item.contains(active));
  const next = index === -1 ? (direction === 1 ? 0 : items.length - 1) : (index + direction + items.length) % items.length;
  items[next]?.focus();
}

function focusFirst(): void {
  focusables()[0]?.focus();
}

function isInsideUndoTarget(event: KeyboardEvent): boolean {
  if (undo === null) return false;
  if (event.composedPath().includes(undo.target)) return true;
  const active = deepActiveElement();
  return active !== null && (active === undo.target || undo.target.contains(active));
}

// Inter (SIL OFL 1.1, extension/fonts/LICENSE-Inter.txt) ships with the extension. @font-face inside a shadow
// root is ignored by Chrome, so the face is added to the page's font set under a private name. If the page's
// CSP blocks it, the panel falls back to the next fonts in --sya-font.
let fontRegistered = false;
function registerPanelFont(): void {
  if (fontRegistered || typeof FontFace === "undefined") return;
  fontRegistered = true;
  try {
    const face = new FontFace("SYA Inter", `url(${chrome.runtime.getURL("fonts/InterVariable.woff2")}) format("woff2")`, {
      weight: "100 900",
      display: "swap",
    });
    document.fonts.add(face);
    void face.load().catch(() => undefined);
  } catch {
    // keep the fallback fonts
  }
}

function ensureUi(): Ui {
  if (ui !== null) return ui;

  registerPanelFont();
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
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-label", labelsFor(lang).productName);
  panel.hidden = true;
  shadow.appendChild(panel);

  const toast = document.createElement("div");
  toast.className = "sya-toast";
  toast.setAttribute("role", "status");
  toast.setAttribute("aria-live", "polite");
  toast.hidden = true;
  shadow.appendChild(toast);

  document.documentElement.appendChild(host);
  ui = { host, shadow, panel, toast };
  return ui;
}

function trackPosition(target: HTMLElement | null): void {
  stopPositionTracking();
  const panel = ui?.panel;
  if (panel === undefined) return;
  let lastGeometry: Array<number | undefined> | null = null;
  let frame: number | null = null;
  const update = (): void => {
    frame = null;
    const rect = target?.isConnected ? target.getBoundingClientRect() : null;
    const viewport = [window.innerWidth, window.innerHeight] as const;
    const bounds = [...viewport, rect?.left, rect?.top, rect?.width, rect?.height];
    const geometry = [...bounds, panel.offsetHeight, panel.scrollHeight];
    if (lastGeometry !== null && geometry.every((value, index) => value === lastGeometry?.[index])) return;
    positionPanel(panel, target !== null && rect !== null ? visualBox(target, rect) : null, ...viewport);
    lastGeometry = [...bounds, panel.offsetHeight, panel.scrollHeight];
  };
  const schedule = (): void => {
    if (frame === null) frame = window.requestAnimationFrame(update);
  };
  window.addEventListener("scroll", schedule, true);
  window.addEventListener("resize", schedule);
  const resizeWatch = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(schedule);
  resizeWatch?.observe(panel);
  if (target !== null) resizeWatch?.observe(target);
  stopTracking = () => {
    if (frame !== null) window.cancelAnimationFrame(frame);
    resizeWatch?.disconnect();
    window.removeEventListener("scroll", schedule, true);
    window.removeEventListener("resize", schedule);
  };
  update();
}

function stopPositionTracking(): void {
  stopTracking?.();
  stopTracking = null;
}

function positionPanel(panel: HTMLElement, rect: DOMRect | null, viewportWidth: number, viewportHeight: number): void {
  const width = panelWidthFor(viewportWidth);
  panel.style.width = `${width}px`;

  // Measure the natural height (CSS caps only), not the height a previous placement squeezed it to.
  panel.style.maxHeight = "";
  const height = panel.offsetHeight;
  if (rect === null) {
    panel.style.left = `${Math.max(PANEL_MARGIN, (viewportWidth - width) / 2)}px`;
    panel.style.top = `${Math.max(PANEL_MARGIN, (viewportHeight - height) / 3)}px`;
    panel.dataset.placement = "center";
    return;
  }
  const placement = placePanel({
    prefer: panelSide ?? undefined,
    target: { top: rect.top, bottom: rect.bottom, left: rect.left },
    panelWidth: width,
    panelHeight: height,
    viewportWidth,
    viewportHeight,
  });
  panel.style.left = `${placement.left}px`;
  panel.style.top = `${placement.top}px`;
  if (placement.maxHeight !== undefined) panel.style.maxHeight = `${placement.maxHeight}px`;
  panel.dataset.placement = placement.above ? "above" : "below";
  panelSide = placement.above ? "above" : "below";
}

// The box as the user sees it: chat sites wrap the text field in a padded, rounded composer, and the
// panel must clear that, not just the bare field. Climb while the ancestor stays close to the field's
// size, keeping the outermost one that draws a background or border.
function visualBox(target: HTMLElement, own: DOMRect): DOMRect {
  let best = own;
  let el = target.parentElement;
  for (let i = 0; i < 6 && el !== null && el !== document.body; i += 1, el = el.parentElement) {
    const r = el.getBoundingClientRect();
    if (r.height > own.height + 180 || r.width > own.width + 240) break;
    const css = getComputedStyle(el);
    const painted = parseFloat(css.borderTopWidth) > 0 || css.boxShadow !== "none" || backgroundColor(css).alpha > 0.05;
    if (painted) best = r;
  }
  return best;
}

// The wait (models take 4-19 s): three soft dots, a line that moves on in stages instead of a stopwatch
// (counting seconds makes a wait feel longer), and in ask mode the shape of the questions to come, so
// the panel does not jump from a strip to a tall card when they arrive.
const WAIT_HINT_MS = 4000;
const WAIT_SLOW_MS = 12000;
let waitStartedAt = 0;
let waitTicker: number | null = null;

function stopWaitTicker(): void {
  if (waitTicker !== null) window.clearInterval(waitTicker);
  waitTicker = null;
}

function loadingStatus(text: string, labels: Labels, draft: string | null): HTMLElement {
  const box = document.createElement("div");
  box.className = "sya-wait";
  const status = document.createElement("div");
  status.className = "sya-status sya-status--loading";
  status.setAttribute("role", "status");
  const dots = document.createElement("span");
  dots.className = "sya-dots";
  dots.setAttribute("aria-hidden", "true");
  for (let i = 0; i < 3; i += 1) dots.appendChild(document.createElement("i"));
  const label = document.createElement("span");
  label.className = "sya-wait-label";
  label.textContent = text;
  status.append(dots, label);
  box.appendChild(status);

  if (draft !== null) {
    const excerpt = document.createElement("div");
    excerpt.className = "sya-wait-draft";
    excerpt.textContent = draft;
    const skeleton = document.createElement("div");
    skeleton.className = "sya-skeleton";
    skeleton.setAttribute("aria-hidden", "true");
    for (let i = 0; i < 2; i += 1) {
      const card = document.createElement("div");
      card.className = "sya-skeleton-card";
      card.append(document.createElement("i"), document.createElement("b"));
      skeleton.appendChild(card);
    }
    box.append(excerpt, skeleton);
  }

  if (waitStartedAt === 0) waitStartedAt = Date.now();
  const tick = (): void => {
    const waited = Date.now() - waitStartedAt;
    const next = waited >= WAIT_SLOW_MS ? labels.waitSlow : waited >= WAIT_HINT_MS && draft !== null ? labels.waitHint : text;
    if (label.textContent !== next) label.textContent = next;
  };
  tick();
  waitTicker = window.setInterval(tick, 500);
  return box;
}

function clearNote(labels: Labels): HTMLElement {
  const note = document.createElement("div");
  note.className = "sya-clear-note";
  note.textContent = labels.clearNote;
  return note;
}

function cancelButton(labels: Labels): HTMLButtonElement {
  return button(labels.cancel, "sya-btn", closePanel);
}

function render(root: Ui, model: ShowModel, reason: FallbackReason | null): void {
  stopWaitTicker();
  if (model.status !== "loading") waitStartedAt = 0;
  clear(root.panel);
  privacyEl = null;
  refs = null;
  const labels = labelsFor(lang);
  root.panel.className = `sya-panel sya-panel--${model.status}`;

  const header = document.createElement("div");
  header.className = "sya-header";
  const brand = document.createElement("span");
  brand.className = "sya-brand";
  brand.textContent = labels.productName;
  header.appendChild(brand);
  if (model.mock === true) header.appendChild(mockBadge(labels));
  root.panel.appendChild(header);

  if (isElicit(model)) {
    renderElicit(root, model, reason, labels);
    return;
  }

  if (model.status === "loading") {
    root.panel.appendChild(loadingStatus(labels.rewriting, labels, null));
    root.panel.appendChild(footer([cancelButton(labels)], labels.cancelHint));
    return;
  }

  if (model.status === "error") {
    renderError(root, model, labels);
    return;
  }

  if (model.status === "unchanged") {
    const status = document.createElement("div");
    status.className = "sya-status";
    status.textContent = labels.unchanged;
    root.panel.appendChild(status);
    root.panel.appendChild(clearNote(labels));
    return;
  }

  if (reason !== null) root.panel.appendChild(notice(reason, labels, false));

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
        link.textContent = addition.sourceName !== "" ? addition.sourceName : labels.source;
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

function renderElicit(root: Ui, model: ElicitPanelModel, reason: FallbackReason | null, labels: Labels): void {
  if (model.status === "loading") {
    root.panel.appendChild(loadingStatus(labels.asking, labels, model.original));
    root.panel.appendChild(footer([cancelButton(labels)], labels.cancelHint));
    return;
  }

  if (model.status === "error") {
    renderError(root, model, labels);
    return;
  }

  if (model.status === "clear") {
    const status = document.createElement("div");
    status.className = "sya-status";
    status.textContent = labels.alreadyClear;
    root.panel.appendChild(status);
    root.panel.appendChild(clearNote(labels));
    return;
  }

  if (reason !== null) {
    root.panel.appendChild(notice(reason, labels, true));
    const composed = document.createElement("div");
    composed.className = "sya-rewritten";
    composed.textContent = composedText(model);
    root.panel.appendChild(composed);

    const copy = button(labels.askCopy, "sya-btn sya-btn-primary", () => {
      void copyRewrite(composedText(model), copy);
    });
    root.panel.appendChild(footer([copy, dismissButton(labels)], labels.copyHint));
    return;
  }

  refs = { questions: new Map(), preview: null };
  const list = document.createElement("div");
  list.className = "sya-questions";
  for (const question of model.questions) list.appendChild(questionBlock(question, labels));
  root.panel.appendChild(list);

  const previewTitle = document.createElement("div");
  previewTitle.className = "sya-section-title";
  previewTitle.textContent = labels.previewTitle;
  root.panel.appendChild(previewTitle);

  const previewEl = document.createElement("div");
  previewEl.className = "sya-preview";
  fillPreview(previewEl, model);
  root.panel.appendChild(previewEl);
  refs.preview = previewEl;

  const insert = button(labels.insert, "sya-btn sya-btn-primary", insertComposed);
  insert.dataset.syaFocus = "1";
  const dismiss = dismissButton(labels);
  dismiss.dataset.syaFocus = "1";
  root.panel.appendChild(footer([insert, dismiss], labels.insertHint));

  // Only take focus if the person has not kept typing in their box since the press; a
  // stolen focus breaks an IME composition and misroutes the next keystroke.
  if (draftUnchanged()) focusFirst();
}

function draftUnchanged(): boolean {
  if (pending === null || !pending.target.isConnected) return false;
  return !hasDraftChanged(pending.text, readEditableText(pending.target));
}

function questionBlock(question: ElicitQuestionView, labels: Labels): HTMLElement {
  const block = document.createElement("div");
  block.className = "sya-question";
  block.tabIndex = 0;
  block.dataset.questionId = question.id;
  block.dataset.syaFocus = "1";

  const text = document.createElement("div");
  text.className = "sya-question-text";
  text.textContent = question.question;
  block.appendChild(text);

  const chips = new Map<string, HTMLButtonElement>();
  if (question.options.length > 0) {
    const row = document.createElement("div");
    row.className = "sya-chips";
    for (const option of question.options) {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "sya-chip";
      chip.tabIndex = 0;
      chip.dataset.syaFocus = "1";
      chip.textContent = option;
      chip.setAttribute("aria-pressed", "false");
      chip.addEventListener("click", (event) => {
        if (event.isTrusted === false) return;
        event.preventDefault();
        choose(question.id, option);
      });
      chips.set(option, chip);
      row.appendChild(chip);
    }
    block.appendChild(row);
  }

  const input = document.createElement("input");
  input.type = "text";
  input.className = "sya-input";
  input.placeholder = labels.orType;
  input.dataset.syaFocus = "1";
  input.addEventListener("input", () => {
    answers = setText(answers, question.id, input.value);
    refreshPreview();
  });
  block.appendChild(input);

  const why = whyLine(question, labels);
  if (why.textContent) text.title = why.textContent;
  block.appendChild(why);

  refs?.questions.set(question.id, { block, chips });
  return block;
}

// The quiet line under each question: which expert card asked for it, or plain common sense.
function whyLine(question: ElicitQuestionView, labels: Labels): HTMLElement {
  const line = document.createElement("div");
  line.className = "sya-why";

  if (question.card_id === null) {
    line.textContent = labels.commonSense;
    return line;
  }

  line.appendChild(
    document.createTextNode(additionTag({ title: question.title, titleZh: question.titleZh }, lang)),
  );

  if (isHttpUrl(question.sourceUrl)) {
    const link = document.createElement("a");
    link.className = "sya-source";
    link.href = question.sourceUrl;
    link.target = "_blank";
    link.rel = "noreferrer noopener";
    link.textContent = question.sourceName !== "" ? question.sourceName : labels.source;
    line.append(document.createTextNode(" · "), link);
  }

  return line;
}

function renderError(root: Ui, model: ShowModel, labels: Labels): void {
  const error = document.createElement("div");
  const setup = !isElicit(model) && model.offerMock === true;
  error.className = setup ? "sya-error sya-error--setup" : "sya-error";
  error.textContent = localizedError(model.message, lang);
  root.panel.appendChild(error);

  const buttons: HTMLElement[] = [];
  if (!isElicit(model) && model.offerMock === true) {
    buttons.push(button(labels.tryMock, "sya-btn", enableMockMode));
  }
  if (model.showSettingsLink) {
    buttons.unshift(
      button(labels.openSettings, "sya-btn sya-btn-primary", () => {
        void chrome.runtime.sendMessage({ type: "sya:open-options" }).catch(() => undefined);
      }),
    );
  }
  buttons.push(dismissButton(labels));
  root.panel.appendChild(footer(buttons, labels.dismissHint));
}

function mockBadge(labels: Labels): HTMLElement {
  const badge = document.createElement("span");
  badge.className = "sya-mock-badge";
  badge.textContent = labels.mockBadge;
  return badge;
}

function enableMockMode(): void {
  void chrome.runtime.sendMessage({ type: "sya:enable-mock" }).catch(() => undefined);
}

function notice(reason: FallbackReason, labels: Labels, asked: boolean): HTMLElement {
  const container = document.createElement("div");
  container.className = "sya-notice";

  const line = document.createElement("p");
  line.className = "sya-notice-line";
  line.textContent = asked
    ? reason === "draft-changed"
      ? labels.askDraftChanged
      : reason === "blocked"
        ? labels.askBlocked
        : labels.askBoxGone
    : reason === "draft-changed"
      ? labels.draftChanged
      : reason === "blocked"
        ? labels.blocked
        : labels.boxGone;
  container.appendChild(line);

  const noteText = asked
    ? ""
    : reason === "draft-changed"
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
  // Only the mock-mode notice is shown here; the API host is named on the settings page instead
  // (a relay's address in the panel leaks into screenshots and recordings, and means little to most people).
  privacy.textContent = mockOn ? privacyLine(apiHost, lang, mockOn) : "";
  privacyEl = privacy;
  container.appendChild(privacy);

  return container;
}

function button(label: string, className: string, onClick: () => void): HTMLButtonElement {
  const element = document.createElement("button");
  element.type = "button";
  element.className = className;
  element.textContent = label;
  element.dataset.syaFocus = "1";
  element.addEventListener("click", (event) => {
    // Page scripts can reach the open shadow root; only a real click may act.
    if (event.isTrusted === false) return;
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
    const undoBtn = button(labelsFor(lang).undo, "sya-toast-undo", performUndo);
    const kbd = document.createElement("kbd");
    kbd.textContent = "Ctrl+Z";
    undoBtn.appendChild(kbd);
    root.toast.appendChild(undoBtn);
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
