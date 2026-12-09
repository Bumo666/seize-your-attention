// Content script: reads the focused prompt box, renders the result panel in a Shadow DOM
// so site CSS cannot break it, and only touches the box when the person accepts.

import { findEditableRoot, readEditableText, replaceEditableText } from "./editable.ts";
import {
  elicitKeyAction,
  emptyAnswers,
  loadingElicitModel,
  preview,
  setText,
  toggleChoice,
} from "./elicitPanel.ts";
import type { Answers, ElicitPanelModel, ElicitQuestionView } from "./elicitPanel.ts";
import { errorPanelModel, loadingPanelModel } from "./panelModel.ts";
import type { PanelModel } from "./panelModel.ts";
import { additionTag, detectLang, labelsFor, localizedError, privacyLine } from "./panelText.ts";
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
import type { Mode } from "./settings.ts";

const LOADED_FLAG = "__seizeYourAttentionLoaded";
const HOST_ID = "seize-your-attention-root";
const UNDO_WINDOW_MS = 10000;
const UNCHANGED_VISIBLE_MS = 2000;
const TOAST_VISIBLE_MS = 3000;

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

interface QuestionRefs {
  block: HTMLElement;
  chips: Map<string, HTMLButtonElement>;
}

interface ElicitRefs {
  questions: Map<string, QuestionRefs>;
  preview: HTMLElement | null;
}

let ui: Ui | null = null;
let lastEditable: HTMLElement | null = null;
let pending: PendingRead | null = null;
let current: ShowModel | null = null;
let fallbackReason: FallbackReason | null = null;
let composition: CompositionState = compositionEnded();
let lang: Lang = "en";
let mode: Mode = "ask";
let answers: Answers = {};
let refs: ElicitRefs | null = null;
let closeTimer: number | null = null;
let reposition: (() => void) | null = null;
let undo: UndoState | null = null;
let toastTimer: number | null = null;
let apiHost = "";
let privacyEl: HTMLElement | null = null;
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
  refreshSettings();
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

  if (message.type === "sya:show" && isShowModel(message.model)) {
    handleShow(typeof message.requestId === "string" ? message.requestId : "", message.model);
  }
  return undefined;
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
  const activeRoot = findEditableRoot(deepActiveElement() as Element | null) as HTMLElement | null;
  const fallback = lastEditable !== null && lastEditable.isConnected ? lastEditable : null;
  const target = activeRoot ?? fallback;

  composition = compositionEnded();
  refreshSettings();

  if (target === null) {
    pending = null;
    showPanel(null, errorPanelModel(labelsFor("en").noTextTarget));
    return { ok: false };
  }

  lastEditable = target;
  const text = readEditableText(target);
  pending = { requestId, target, text, lang: detectLang(text) };
  lang = pending.lang;
  answers = {};

  if (text.trim() === "") {
    showPanel(target, errorPanelModel(labelsFor("en").emptyBox));
    return { ok: false };
  }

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
  current = model;
  fallbackReason = reason;
  render(root, model, reason);
  root.panel.hidden = false;
  trackPosition(target);

  if (reason === null && (model.status === "unchanged" || model.status === "clear")) {
    closeTimer = window.setTimeout(() => closePanel(), UNCHANGED_VISIBLE_MS);
  }
}

function closePanel(): void {
  cancelCloseTimer();
  stopPositionTracking();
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
  if (hadFocus && returnTo !== null && returnTo.isConnected) returnTo.focus();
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
  writeBack(model.rewritten, model, false);
}

function insertComposed(): void {
  const model = current;
  if (model === null || !isElicit(model) || model.status !== "questions") return;
  writeBack(composedText(model), model, true);
}

// One write-back path for both modes: the box is the person's, so re-check the draft, verify
// what landed, and fall back to copying rather than half-writing.
function writeBack(text: string, model: ShowModel, asked: boolean): void {
  const target = pending?.target ?? null;
  const draft = pending?.text ?? "";
  if (target === null) return;

  if (!target.isConnected) {
    showPanel(null, model, "gone");
    return;
  }

  if (hasDraftChanged(draft, readEditableText(target))) {
    showPanel(target, model, "draft-changed");
    return;
  }

  const written = replaceEditableText(target, text) && holdsRewrite(readEditableText(target), text);
  if (!written) {
    showPanel(target, model, "blocked");
    return;
  }

  closePanel();
  startUndo(target, draft, text, asked);
}

function startUndo(target: HTMLElement, original: string, rewritten: string, asked: boolean): void {
  clearUndo();
  const timer = window.setTimeout(() => clearUndo(), UNDO_WINDOW_MS);
  undo = { target, original, rewritten, expiresAt: Date.now() + UNDO_WINDOW_MS, timer, lang };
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

  const model = current;
  if (ui === null || ui.panel.hidden || model === null) return;

  if (event.key === "Escape") {
    event.preventDefault();
    event.stopPropagation();
    closePanel();
    return;
  }

  if (isElicit(model)) {
    onElicitKey(event, model);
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

  if (model.status === "ready") {
    event.preventDefault();
    event.stopPropagation();
    acceptRewrite();
    return;
  }

  if (model.status === "loading") {
    // Swallow Enter/Tab so the rough prompt can never be sent mid-rewrite.
    event.preventDefault();
    event.stopPropagation();
    return;
  }

  event.preventDefault();
  event.stopPropagation();
  closePanel();
}

function onElicitKey(event: KeyboardEvent, model: ElicitPanelModel): void {
  const action = elicitKeyAction(event, keyContext());
  if (action === null) return;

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
  refs.preview.textContent = composedText(model);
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

function refreshSettings(): void {
  void loadSettings()
    .then((settings) => {
      mode = settings.mode;
      const host = hostFromBaseUrl(settings.baseUrl);
      const mock = settings.mock === true;
      if (host === apiHost && mock === mockOn) return;
      apiHost = host;
      mockOn = mock;
      if (privacyEl !== null && privacyEl.isConnected) {
        privacyEl.textContent = privacyLine(apiHost, lang, mockOn);
      }
    })
    .catch(() => undefined);
}

function render(root: Ui, model: ShowModel, reason: FallbackReason | null): void {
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
    renderError(root, model, labels);
    return;
  }

  if (model.status === "unchanged") {
    const status = document.createElement("div");
    status.className = "sya-status";
    status.textContent = labels.unchanged;
    root.panel.appendChild(status);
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
    const status = document.createElement("div");
    status.className = "sya-status sya-status--loading";
    const dots = document.createElement("span");
    dots.className = "sya-dots";
    dots.textContent = "···";
    const label = document.createElement("span");
    label.textContent = labels.asking;
    status.append(dots, label);
    root.panel.appendChild(status);
    root.panel.appendChild(footer([dismissButton(labels)], labels.dismissHint));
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

  const original = document.createElement("div");
  original.className = "sya-original";
  original.textContent = model.original;
  root.panel.appendChild(original);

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
  previewEl.textContent = composedText(model);
  root.panel.appendChild(previewEl);
  refs.preview = previewEl;

  const insert = button(labels.insert, "sya-btn sya-btn-primary", insertComposed);
  insert.dataset.syaFocus = "1";
  const dismiss = dismissButton(labels);
  dismiss.dataset.syaFocus = "1";
  root.panel.appendChild(footer([insert, dismiss], labels.insertHint));

  focusFirst();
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
      chip.tabIndex = -1;
      chip.textContent = option;
      chip.setAttribute("aria-pressed", "false");
      chip.addEventListener("click", (event) => {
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

  block.appendChild(whyLine(question, labels));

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
  error.className = "sya-error";
  error.textContent = localizedError(model.message, lang);
  root.panel.appendChild(error);

  const buttons: HTMLElement[] = [];
  if (!isElicit(model) && model.offerMock === true) {
    buttons.push(button(labels.tryMock, "sya-btn sya-btn-primary", enableMockMode));
  }
  if (model.showSettingsLink) {
    buttons.push(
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
  privacy.textContent = privacyLine(apiHost, lang, mockOn);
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
