// Reading and replacing text in the three kinds of prompt boxes the extension meets:
// <textarea>, <input type="text"-like> and contenteditable editors (ProseMirror on
// ChatGPT / Claude, Quill on Gemini, Lexical and friends).
//
// The detection helpers take a minimal structural shape, not real DOM types, so they can
// be unit-tested as plain objects (no jsdom).

export type EditableKind = "textarea" | "input" | "contenteditable";

export interface EditableCandidate {
  tagName?: string | undefined;
  type?: string | undefined;
  autocomplete?: string | null | undefined;
  isContentEditable?: boolean | undefined;
  parentElement?: EditableCandidate | null | undefined;
}

export interface EditableTextSource extends EditableCandidate {
  value?: string | undefined;
  innerText?: string | null | undefined;
  textContent?: string | null | undefined;
}

// Only free prose boxes. Passwords, email addresses, phone numbers, URLs and numbers are
// personal data the person did not offer to the model, so they are never read or written.
const TEXT_INPUT_TYPES = new Set(["", "text", "search"]);
const SENSITIVE_INPUT_TYPES = new Set(["password", "email", "tel", "url", "number", "hidden"]);

/** Password-manager and card fields, whatever the input type claims. */
export function isSensitiveAutocomplete(autocomplete: string | null | undefined): boolean {
  if (typeof autocomplete !== "string") return false;
  const value = autocomplete.toLowerCase();
  return value.includes("password") || value.includes("cc-") || value.includes("one-time-code");
}

/** True when the node or one of its ancestors is a password / payment / contact field. */
export function isSensitiveTarget(node: EditableCandidate | null | undefined): boolean {
  let current = node ?? null;
  while (current !== null) {
    const tag = (current.tagName ?? "").toUpperCase();
    if (tag === "INPUT" && SENSITIVE_INPUT_TYPES.has((current.type ?? "text").toLowerCase())) {
      return true;
    }
    if ((tag === "INPUT" || tag === "TEXTAREA") && isSensitiveAutocomplete(current.autocomplete)) {
      return true;
    }
    current = current.parentElement ?? null;
  }
  return false;
}

export function kindOf(node: EditableCandidate | null | undefined): EditableKind | null {
  if (node === null || node === undefined) return null;
  if (isSensitiveTarget(node)) return null;
  const tag = (node.tagName ?? "").toUpperCase();
  if (tag === "TEXTAREA") return "textarea";
  if (tag === "INPUT") {
    const type = (node.type ?? "text").toLowerCase();
    return TEXT_INPUT_TYPES.has(type) ? "input" : null;
  }
  return node.isContentEditable === true ? "contenteditable" : null;
}

// Walk up from the node under the cursor to the element we should read and replace.
// For contenteditable we return the outermost editable ancestor: that is the editor
// root the site's own handlers are attached to, not a nested <p> or <span>.
export function findEditableRoot(
  start: EditableCandidate | null | undefined,
): EditableCandidate | null {
  let node = start ?? null;
  while (node !== null) {
    const kind = kindOf(node);
    if (kind === "textarea" || kind === "input") return node;
    if (kind === "contenteditable") {
      let root = node;
      let parent = root.parentElement ?? null;
      while (parent !== null && kindOf(parent) === "contenteditable") {
        root = parent;
        parent = root.parentElement ?? null;
      }
      return root;
    }
    node = node.parentElement ?? null;
  }
  return null;
}

export function readEditableText(element: EditableTextSource): string {
  const kind = kindOf(element);
  if (kind === "textarea" || kind === "input") return element.value ?? "";
  const text = element.innerText ?? element.textContent ?? "";
  return text.replace(/\u00a0/g, " ").trim();
}

/**
 * The part of `composed` that follows the untouched `original`, or "" when nothing was
 * added, or null when `composed` does not extend `original` (so appending is unsafe).
 */
export function appendedSuffix(composed: string, original: string): string | null {
  if (composed === original) return "";
  const base = original.replace(/\s+$/, "");
  if (base !== "" && composed.startsWith(base)) return composed.slice(base.length);
  return null;
}

/** Replace the whole box (rewrite mode). */
export function replaceEditableText(element: HTMLElement, text: string): boolean {
  const kind = kindOf(element);
  if (kind === null) return false;
  element.focus();
  if (kind === "contenteditable") return replaceContentEditable(element, text);
  return replaceFormField(element as HTMLTextAreaElement | HTMLInputElement, kind, text);
}

/**
 * How an append landed: "native" went through the browser's editing pipeline (the editor saw
 * it as typing, and one native undo takes it back); "native-unformatted" also cleared the bold
 * or code it would have inherited (two native undo steps). A returned node is a DOM append
 * that needs to be removed directly because native undo does not track it.
 */
export type AppendedRun = Text | HTMLParagraphElement;
export type AppendResult = "native" | "native-unformatted" | AppendedRun | false;

/**
 * Append `text` at the end without touching what is already there (ask mode). The existing
 * text keeps its formatting, links and code; the new text only grows the end of the box.
 */
export function insertEditableText(element: HTMLElement, text: string): AppendResult {
  const kind = kindOf(element);
  if (kind === null) return false;
  element.focus();
  if (kind === "contenteditable") return appendContentEditable(element, text);
  return appendFormField(element as HTMLTextAreaElement | HTMLInputElement, kind, text) ? "native" : false;
}

// Selecting the element's contents and inserting replaces the text through the browser's
// own editing pipeline, so ProseMirror / React see a normal input event and update their
// state. execCommand is deprecated but is the only cross-editor API that does this.
function replaceContentEditable(element: HTMLElement, text: string): boolean {
  const doc = element.ownerDocument;
  selectContents(element);
  return doc.execCommand("insertText", false, text);
}

// Rich editors (ProseMirror, Quill, Lexical, Slate) keep their own model of the text. A text
// node added behind their back is re-parsed as a new paragraph, reverted, or never reaches the
// model and is lost on send (seen on real sites). So the caret goes after the last character of
// the existing text and the browser types the suffix in, exactly as if the person had; the bare
// node is only the fallback for boxes where the browser refuses to edit.
function appendContentEditable(element: HTMLElement, text: string): AppendResult {
  const doc = element.ownerDocument;
  const last = lastTextNode(element);
  if (last !== null) {
    // A caret at the end of a list item, heading or similar block still types inside it.
    // Add a sibling paragraph at the editor root so all existing markup stays intact.
    for (let el = last.parentElement; el !== null && el !== element; el = el.parentElement) {
      if (SEPARATE_APPEND.has(el.tagName) ||
          (el.tagName === "CODE" && /^(block|flow-root|flex|grid|table|list-item)\b/.test(getComputedStyle(el).display))) {
        const paragraph = doc.createElement("p");
        const run = doc.createTextNode(text);
        paragraph.append(run);
        appendRun(element, paragraph, run);
        return paragraph;
      }
    }

    const caret = doc.createRange();
    caret.setStart(last, last.length);
    caret.collapse(true);
    const selection = doc.defaultView?.getSelection() ?? null;
    if (selection !== null) {
      selection.removeAllRanges();
      selection.addRange(caret);
      const before = last.length;
      if (doc.execCommand("insertText", false, text)) {
        return unformatAppended(element, last, before, selection) ? "native-unformatted" : "native";
      }
    }
  }
  const run = doc.createTextNode(text);
  appendRun(element, run, run);
  return run;
}

const SEPARATE_APPEND = new Set(["PRE", "LI", "H1", "H2", "H3", "H4", "H5", "H6", "BLOCKQUOTE", "TD"]);

// Inline formatting a typed suffix would inherit from the end of the draft. Links are left out:
// browsers already type outside a link's end.
const INLINE_FORMAT = new Set([
  "B", "STRONG", "I", "EM", "U", "S", "STRIKE", "DEL", "INS", "CODE", "KBD", "SAMP", "TT",
  "SUB", "SUP", "MARK", "SMALL", "BIG", "FONT",
]);

// A draft that ends in bold or `code` would make the typed answer bold or code too. Select just
// the characters we typed and clear their inline formatting through the same editing pipeline;
// the draft's own formatting is untouched (verified in Chromium: <code>API</code>。X).
function unformatAppended(element: HTMLElement, node: Text, from: number, selection: Selection): boolean {
  if (!node.isConnected || node.length <= from) return false;
  let formatted = false;
  for (let el = node.parentElement; el !== null && el !== element; el = el.parentElement) {
    if (INLINE_FORMAT.has(el.tagName)) formatted = true;
  }
  if (!formatted) return false;
  const doc = element.ownerDocument;
  const typed = doc.createRange();
  typed.setStart(node, from);
  typed.setEnd(node, node.length);
  selection.removeAllRanges();
  selection.addRange(typed);
  const cleared = doc.execCommand("removeFormat");
  selection.collapseToEnd();
  return cleared;
}

/** The last text node that holds something other than whitespace (layout whitespace between blocks is skipped). */
function lastTextNode(element: HTMLElement): Text | null {
  const walker = element.ownerDocument.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  let found: Text | null = null;
  for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
    if ((node.textContent ?? "").trim() !== "") found = node as Text;
  }
  return found;
}

function appendRun(element: HTMLElement, appended: AppendedRun, run: Text): void {
  const doc = element.ownerDocument;
  const range = doc.createRange();
  const selection = doc.defaultView?.getSelection() ?? null;
  element.appendChild(appended);
  range.setStart(run, run.length);
  range.collapse(true);
  if (selection !== null) {
    selection.removeAllRanges();
    selection.addRange(range);
  }
  element.dispatchEvent(
    new InputEvent("input", { bubbles: true, inputType: "insertText", data: run.data }),
  );
}

/**
 * Undo our own append by removing the exact text run we added. Native undo does not track
 * DOM mutations, and replacing the whole content would flatten the editor, so the run is
 * removed directly — only while it is still the last child and still holds our text.
 */
export function removeAppendedRun(element: HTMLElement, run: AppendedRun, text: string): boolean {
  if (element.lastChild !== run || run.textContent !== text) return false;
  element.removeChild(run);
  element.dispatchEvent(
    new InputEvent("input", { bubbles: true, inputType: "deleteContentBackward" }),
  );
  return true;
}

function selectContents(element: HTMLElement): void {
  const doc = element.ownerDocument;
  const range = doc.createRange();
  range.selectNodeContents(element);
  const selection = doc.defaultView?.getSelection() ?? null;
  if (selection !== null) {
    selection.removeAllRanges();
    selection.addRange(range);
  }
}

function replaceFormField(
  element: HTMLTextAreaElement | HTMLInputElement,
  kind: "textarea" | "input",
  text: string,
): boolean {
  element.select();
  // A single-line input drops newlines, which would make the write-back verification fail
  // after the box was already changed. Fold them to spaces first instead.
  const value = kind === "input" ? text.replace(/\s*\n\s*/g, " ") : text;
  if (element.ownerDocument.execCommand("insertText", false, value)) return true;

  // Fallback: use the native value setter so a React controlled input notices the change.
  const setter = Object.getOwnPropertyDescriptor(valuePrototype(kind), "value")?.set;
  if (setter !== undefined) setter.call(element, value);
  else element.value = value;
  element.dispatchEvent(
    new InputEvent("input", { bubbles: true, inputType: "insertText", data: value }),
  );
  return true;
}

function appendFormField(
  element: HTMLTextAreaElement | HTMLInputElement,
  kind: "textarea" | "input",
  text: string,
): boolean {
  const value = kind === "input" ? text.replace(/\s*\n\s*/g, " ") : text;
  const end = element.value.length;
  element.setSelectionRange(end, end);
  if (element.ownerDocument.execCommand("insertText", false, value)) return true;

  const setter = Object.getOwnPropertyDescriptor(valuePrototype(kind), "value")?.set;
  if (setter !== undefined) setter.call(element, element.value + value);
  else element.value += value;
  element.dispatchEvent(
    new InputEvent("input", { bubbles: true, inputType: "insertText", data: value }),
  );
  return true;
}

function valuePrototype(kind: "textarea" | "input"): object {
  return kind === "textarea" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
}
