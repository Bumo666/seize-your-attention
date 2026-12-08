// Pure write-back safety rules. No DOM and no chrome APIs, so every rule can be unit-tested.
//
// The rules exist because the box belongs to the person, not to us:
//   - while an input method is composing, Enter and Tab are the input method's keys;
//   - the draft we were asked to rewrite may have moved on since we read it;
//   - a site may silently refuse our edit;
//   - after we did write, the person may have typed over it, so undo must stand down.

export interface KeyEventLike {
  key: string;
  shiftKey: boolean;
  altKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  isComposing?: boolean | undefined;
  keyCode?: number | undefined;
}

export interface CompositionState {
  composing: boolean;
}

export function compositionStarted(): CompositionState {
  return { composing: true };
}

export function compositionEnded(): CompositionState {
  return { composing: false };
}

/** Enter / Tab with no modifier is the only key that may accept the rewrite. */
export function isAcceptKey(event: KeyEventLike): boolean {
  return (
    (event.key === "Enter" || event.key === "Tab") &&
    !event.shiftKey &&
    !event.altKey &&
    !event.ctrlKey &&
    !event.metaKey
  );
}

/**
 * True while the key belongs to the input method. `keyCode === 229` catches the commit key on
 * engines that report the composition as finished before the keydown reaches the page.
 */
export function isImeKey(event: KeyEventLike, state: CompositionState): boolean {
  return state.composing || event.isComposing === true || event.keyCode === 229;
}

/** The draft must still be byte-for-byte what we read when the shortcut was pressed. */
export function hasDraftChanged(draftAtTrigger: string, current: string): boolean {
  return draftAtTrigger !== current;
}

/** After writing, the box has to actually contain the rewrite. */
export function holdsRewrite(current: string, rewritten: string): boolean {
  const wanted = comparable(rewritten);
  return wanted !== "" && comparable(current).includes(wanted);
}

/** Undo may only run while the box still holds exactly the rewrite we wrote. */
export function holdsExactly(current: string, expected: string): boolean {
  return comparable(current) === comparable(expected);
}

// Editors reflow whitespace and turn spaces into non-breaking ones, so compare on a
// whitespace-insensitive form while still requiring the same words in the same order.
function comparable(text: string): string {
  return text.replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim();
}
