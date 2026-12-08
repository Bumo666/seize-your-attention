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
  isContentEditable?: boolean | undefined;
  parentElement?: EditableCandidate | null | undefined;
}

export interface EditableTextSource extends EditableCandidate {
  value?: string | undefined;
  innerText?: string | null | undefined;
  textContent?: string | null | undefined;
}

const TEXT_INPUT_TYPES = new Set(["", "text", "search", "email", "url", "tel", "password"]);

export function kindOf(node: EditableCandidate | null | undefined): EditableKind | null {
  if (node === null || node === undefined) return null;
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

export function replaceEditableText(element: HTMLElement, text: string): boolean {
  const kind = kindOf(element);
  if (kind === null) return false;
  element.focus();
  if (kind === "contenteditable") return replaceContentEditable(element, text);
  return replaceFormField(element as HTMLTextAreaElement | HTMLInputElement, kind, text);
}

// Selecting the element's contents and inserting replaces the text through the browser's
// own editing pipeline, so ProseMirror / React see a normal input event and update their
// state. execCommand is deprecated but is the only cross-editor API that does this.
function replaceContentEditable(element: HTMLElement, text: string): boolean {
  const doc = element.ownerDocument;
  const range = doc.createRange();
  range.selectNodeContents(element);
  const selection = doc.defaultView?.getSelection() ?? null;
  if (selection !== null) {
    selection.removeAllRanges();
    selection.addRange(range);
  }
  if (doc.execCommand("insertText", false, text)) return true;

  // Fallback for editors that block execCommand: overwrite and announce an input event.
  element.textContent = text;
  element.dispatchEvent(
    new InputEvent("input", { bubbles: true, inputType: "insertText", data: text }),
  );
  return true;
}

function replaceFormField(
  element: HTMLTextAreaElement | HTMLInputElement,
  kind: "textarea" | "input",
  text: string,
): boolean {
  element.select();
  if (element.ownerDocument.execCommand("insertText", false, text)) return true;

  // Fallback: use the native value setter so a React controlled input notices the change.
  const proto = kind === "textarea" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
  if (setter !== undefined) setter.call(element, text);
  else element.value = text;
  element.dispatchEvent(
    new InputEvent("input", { bubbles: true, inputType: "insertText", data: text }),
  );
  return true;
}
