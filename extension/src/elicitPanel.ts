// Pure view-model, answer state and key map for the question panel (elicit mode).
// No DOM and no chrome APIs, so every rule can be unit-tested.

import { compose } from "../../src/core/compose.ts";
import type { ElicitResult } from "../../src/core/elicit.ts";
import type { IntakeCard, Question } from "../../src/core/types.ts";
import { friendlyError } from "./panelModel.ts";
import type { KeyEventLike } from "./safety.ts";

export type ElicitStatus = "loading" | "questions" | "clear" | "error";

/** A question plus what the panel needs to say why it was asked. */
export interface ElicitQuestionView extends Question {
  title: string;
  titleZh: string;
  sourceName: string;
  sourceUrl: string;
}

export interface ElicitPanelModel {
  mode: "elicit";
  status: ElicitStatus;
  original: string;
  questions: ElicitQuestionView[];
  message: string;
  showSettingsLink: boolean;
  /** Set when the result came from demo mode; the panel shows a "mock" badge. */
  mock?: boolean;
}

export const ELICIT_LOADING_MESSAGE = "Asking…";
export const ELICIT_CLEAR_MESSAGE = "Already clear — nothing to add";

export function loadingElicitModel(original: string): ElicitPanelModel {
  return {
    mode: "elicit",
    status: "loading",
    original,
    questions: [],
    message: ELICIT_LOADING_MESSAGE,
    showSettingsLink: false,
  };
}

export function errorElicitModel(raw: string, original = ""): ElicitPanelModel {
  const friendly = friendlyError(raw);
  return {
    mode: "elicit",
    status: "error",
    original,
    questions: [],
    message: friendly.message,
    showSettingsLink: friendly.showSettingsLink,
  };
}

export function buildElicitModel(result: ElicitResult, cards: IntakeCard[], original: string): ElicitPanelModel {
  if (result.error !== undefined) return errorElicitModel(result.error, original);

  if (result.clear || result.questions.length === 0) {
    return {
      mode: "elicit",
      status: "clear",
      original,
      questions: [],
      message: ELICIT_CLEAR_MESSAGE,
      showSettingsLink: false,
    };
  }

  const byId = new Map(cards.map((card) => [card.id, card]));
  const questions: ElicitQuestionView[] = result.questions.map((question) => {
    const card = question.card_id === null ? undefined : byId.get(question.card_id);
    return {
      ...question,
      card_id: card === undefined ? null : question.card_id,
      title: card?.title ?? "",
      titleZh: card?.title_zh ?? "",
      sourceName: card?.source.name ?? "",
      sourceUrl: card?.source.url ?? "",
    };
  });

  return {
    mode: "elicit",
    status: "questions",
    original,
    questions,
    message: "",
    showSettingsLink: false,
  };
}

// ---- answers ----

export interface AnswerState {
  /** The chip the person picked, or null. */
  choice: string | null;
  /** What the person typed; replaces the chip choice when it is not blank. */
  text: string;
}

export type Answers = Record<string, AnswerState>;

export function emptyAnswers(questions: ReadonlyArray<{ id: string }>): Answers {
  const answers: Answers = {};
  for (const question of questions) answers[question.id] = { choice: null, text: "" };
  return answers;
}

export function toggleChoice(answers: Answers, id: string, option: string): Answers {
  const current = answers[id] ?? { choice: null, text: "" };
  return { ...answers, [id]: { ...current, choice: current.choice === option ? null : option } };
}

export function setText(answers: Answers, id: string, text: string): Answers {
  const current = answers[id] ?? { choice: null, text: "" };
  return { ...answers, [id]: { ...current, text } };
}

/** Typed text wins over the chip; nothing chosen and nothing typed means skipped. */
export function answerOf(state: AnswerState | undefined): string {
  if (state === undefined) return "";
  const typed = state.text.trim();
  if (typed !== "") return typed;
  return state.choice ?? "";
}

export function answersFor(answers: Answers): Record<string, string> {
  const filled: Record<string, string> = {};
  for (const [id, state] of Object.entries(answers)) filled[id] = answerOf(state);
  return filled;
}

export function preview(original: string, questions: Question[], answers: Answers): string {
  return compose(original, questions, answersFor(answers));
}

// ---- keys ----

export type ElicitKeyAction =
  | { kind: "close" }
  | { kind: "insert" }
  | { kind: "move"; direction: 1 | -1 }
  | { kind: "pick"; index: number }
  /** The key belongs to the panel but must do nothing (plain Enter never inserts). */
  | { kind: "hold" };

export interface ElicitKeyContext {
  /** Focus is inside a free-text field, so digits and letters are the person's typing. */
  inTextField: boolean;
  /** How many options the focused question has. */
  optionCount: number;
}

export function elicitKeyAction(event: KeyEventLike, ctx: ElicitKeyContext): ElicitKeyAction | null {
  if (event.key === "Escape") return { kind: "close" };

  if (event.key === "Enter") {
    if (event.ctrlKey || event.metaKey) {
      return !event.altKey && !event.shiftKey ? { kind: "insert" } : null;
    }
    return { kind: "hold" };
  }

  if (event.key === "Tab") {
    if (event.ctrlKey || event.metaKey || event.altKey) return null;
    return { kind: "move", direction: event.shiftKey ? -1 : 1 };
  }

  if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return null;
  if (ctx.inTextField) return null;

  const digit = /^[1-4]$/.exec(event.key);
  if (digit === null) return null;
  const index = Number(digit[0]) - 1;
  return index < ctx.optionCount ? { kind: "pick", index } : null;
}
