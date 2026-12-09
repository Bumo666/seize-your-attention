// Demo mode: build a believable result from the local cards alone.
// Pure and instant — no fetch, no chrome APIs, no model, no key. The panel and the
// write-back path are the same ones the real engine uses; only the content is canned.

import { classify } from "../../src/core/classify.ts";
import { selectCards } from "../../src/core/select.ts";
import type { ElicitResult } from "../../src/core/elicit.ts";
import type { RewriteResult } from "../../src/core/rewrite.ts";
import type { Card, IntakeCard, Question, TaskType } from "../../src/core/types.ts";
import { detectLang } from "./panelText.ts";

export const MOCK_SENTENCE_ZH = "补充：{answer}。";
export const MOCK_SENTENCE_EN = "Note: {answer}.";

const TERMINAL = /[。！？.!?…]$/;

/** Ask-mode demo: the original text plus a question for each of the top 2 intake cards. */
export function mockElicit(text: string, cards: IntakeCard[]): ElicitResult {
  const { types, trivial } = classify(text);

  if (trivial) {
    return { clear: true, questions: [], types, selectedCards: [], skipped: "trivial" };
  }

  const zh = detectLang(text) === "zh";
  const selected = pickMockIntake(cards, types);
  const questions: Question[] = selected.map((card, index) => ({
    id: `q${index + 1}`,
    card_id: card.id,
    question: zh ? card.ask_zh : card.ask,
    options: [],
    sentence: zh ? MOCK_SENTENCE_ZH : MOCK_SENTENCE_EN,
  }));

  return {
    clear: questions.length === 0,
    questions,
    types,
    selectedCards: selected.map((card) => card.id),
  };
}

/** Rewrite-mode demo: the original followed by the advice of the top 2 work cards. */
export function mockRewrite(text: string, cards: Card[]): RewriteResult {
  const { types, trivial } = classify(text);

  if (trivial) {
    return { unchanged: true, rewritten: text, additions: [], types, selectedCards: [], skipped: "trivial" };
  }

  const zh = detectLang(text) === "zh";
  const selected = selectCards(cards, types, 2);
  const selectedCards = selected.map((card) => card.id);

  if (selected.length === 0) {
    return { unchanged: true, rewritten: text, additions: [], types, selectedCards, skipped: "no-cards" };
  }

  const additions = selected.map((card) => ({
    card_id: card.id,
    text: zh ? card.add_zh : card.add,
  }));

  return {
    unchanged: false,
    rewritten: appendAdditions(text, additions.map((addition) => addition.text), zh),
    additions,
    types,
    selectedCards,
  };
}

// Same stitching rule as compose(): keep the original intact, close it with a full stop, then
// append the additions in order (no space in Chinese, one space in English).
function appendAdditions(original: string, texts: string[], zh: boolean): string {
  let base = original.replace(/\s+$/, "");
  if (base !== "" && !TERMINAL.test(base)) base += zh ? "。" : ".";
  return [base, ...texts].filter((part) => part !== "").join(zh ? "" : " ");
}

// Demo picks: the two intake questions that best show the idea for each task type (hand-chosen by the lead).
// Falls back to the generic ranking when a card is missing.
const MOCK_PICKS: Record<TaskType, string[]> = {
  coding: ["intake.coding.real-input", "intake.coding.must-stay-unchanged"],
  debugging: ["intake.debugging.moment-of-failure", "intake.debugging.working-failing-difference"],
  refactor: ["intake.coding.must-stay-unchanged", "intake.refactor.hidden-callers"],
  research: ["intake.research.scope-boundaries", "intake.research.decision-purpose"],
  data: ["intake.data.row-membership", "intake.data.output-definition"],
  writing: ["intake.writing.reader-action", "intake.writing.required-facts"],
  design: ["intake.writing.medium-constraints", "intake.design.fixed-style"],
  learning: ["intake.learning.learning-goal", "intake.learning.sticking-point"],
  agent: ["intake.agent.approval-boundary", "intake.coding.must-stay-unchanged"],
  general: ["intake.general.situational-constraints", "intake.research.decision-purpose"],
};

export function pickMockIntake(cards: IntakeCard[], types: TaskType[]): IntakeCard[] {
  const byId = new Map(cards.map((card) => [card.id, card]));
  const picked = (MOCK_PICKS[types[0] ?? "general"] ?? [])
    .map((id) => byId.get(id))
    .filter((card): card is IntakeCard => card !== undefined);
  return picked.length === 2 ? picked : selectCards(cards, types, 2);
}
