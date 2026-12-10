import type { IntakeCard, Question, TaskType } from "./types.ts";
import { TASK_TYPES } from "./types.ts";
import { classify } from "./classify.ts";
import { selectCards } from "./select.ts";
import { chat as defaultChat } from "./llm.ts";
import type { ChatConfig, ChatFn } from "./llm.ts";
import { buildElicitSystemPrompt, buildElicitUserMessage } from "./elicitPrompt.ts";

/** Raw model output kept for the eval; not shown to the person. */
export interface ElicitDebug {
  readings: unknown[];
  candidates: unknown[];
}

export interface ElicitResult {
  clear: boolean;
  questions: Question[];
  types: TaskType[];
  selectedCards: string[];
  skipped?: "trivial";
  error?: string;
  debug?: ElicitDebug;
  /** Set when the card-guided reply was unusable and the questions come from a retry without cards. */
  fallback?: "no-cards";
}

export interface ElicitOptions {
  chat?: ChatFn;
  /** How many candidate cards to show the model (default 10). */
  candidates?: number;
  /** Retry once without cards when the card-guided reply is unusable (default true). */
  fallbackWithoutCards?: boolean;
  /** How many questions to keep at most (default 3). */
  maxQuestions?: number;
  signal?: AbortSignal;
  /** Replaces selectCards entirely (the eval uses it to offer random cards). */
  selectOverride?: (cards: IntakeCard[], types: TaskType[]) => IntakeCard[];
}

function stripFence(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed.startsWith("```")) return trimmed;
  const firstNewline = trimmed.indexOf("\n");
  const body = firstNewline === -1 ? trimmed.slice(3) : trimmed.slice(firstNewline + 1);
  const closing = body.lastIndexOf("```");
  return (closing === -1 ? body : body.slice(0, closing)).trim();
}

type ParsedReply = { ok: true; value: unknown } | { ok: false; error: string };

function parseReply(raw: string): ParsedReply {
  // Same tolerance as rewrite: strip a fence, else take the outermost {...}.
  let body = stripFence(raw);
  if (!body.startsWith("{")) {
    const start = body.indexOf("{");
    const end = body.lastIndexOf("}");
    if (start !== -1 && end > start) body = body.slice(start, end + 1);
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(body);
  } catch {
    return { ok: false, error: "Model reply was not valid JSON" };
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    return { ok: false, error: "Model reply was not a JSON object" };
  }
  return { ok: true, value: parsed };
}

function normalizeOptions(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((option): option is string => typeof option === "string")
    .map((option) => option.trim())
    .filter((option) => option !== "")
    .slice(0, 4);
}

function normalizeQuestions(entries: unknown[], allowedCards: Set<string>, maxQuestions: number): Question[] {
  const questions: Question[] = [];
  for (const entry of entries) {
    if (questions.length >= maxQuestions) break;
    if (typeof entry !== "object" || entry === null || Array.isArray(entry)) continue;
    const raw = entry as {
      card_id?: unknown;
      question?: unknown;
      q?: unknown;
      options?: unknown;
      sentence?: unknown;
    };
    // Models sometimes copy the short "q"/"draft" key from the candidates list into the final questions.
    const candidate = { ...raw, question: raw.question ?? raw.q ?? (raw as { draft?: unknown }).draft };

    if (typeof candidate.question !== "string" || candidate.question.trim() === "") continue;
    if (typeof candidate.sentence !== "string") continue;
    const sentence = candidate.sentence.trim();
    if (sentence.split("{answer}").length !== 2) continue;

    const cardId =
      typeof candidate.card_id === "string" && allowedCards.has(candidate.card_id) ? candidate.card_id : null;

    questions.push({
      id: `q${questions.length + 1}`,
      card_id: cardId,
      question: candidate.question.trim(),
      options: normalizeOptions(candidate.options),
      sentence,
    });
  }
  return questions;
}

function parseDebug(value: { readings?: unknown; candidates?: unknown }): ElicitDebug | undefined {
  const readings = Array.isArray(value.readings) ? value.readings : undefined;
  const candidates = Array.isArray(value.candidates) ? value.candidates : undefined;
  if (readings === undefined && candidates === undefined) return undefined;
  return { readings: readings ?? [], candidates: candidates ?? [] };
}

export async function elicit(
  text: string,
  cards: IntakeCard[],
  config: ChatConfig,
  opts: ElicitOptions = {},
): Promise<ElicitResult> {
  const { types, trivial } = classify(text);

  if (trivial) {
    return { clear: true, questions: [], types, selectedCards: [], skipped: "trivial" };
  }

  const selected = opts.selectOverride
    ? opts.selectOverride(cards, types)
    : rankAll(cards, types, opts.candidates);
  const selectedCards = selected.map((card) => card.id);
  const maxQuestions = Math.max(0, opts.maxQuestions ?? 3);

  const fail = (message: string, debug?: ElicitDebug): ElicitResult => ({
    clear: true,
    questions: [],
    types,
    selectedCards,
    error: message,
    ...(debug === undefined ? {} : { debug }),
  });

  const chatFn = opts.chat ?? defaultChat;
  const ask = async (items: IntakeCard[]): Promise<ElicitResult & { degenerate: boolean }> => {
    const ids = items.map((card) => card.id);
    const raw = await chatFn(
      config,
      buildElicitSystemPrompt(maxQuestions),
      buildElicitUserMessage(text, items),
      opts.signal,
    );
    const reply = parseReply(raw);
    if (!reply.ok) return { ...fail(reply.error), selectedCards: ids, degenerate: true };

    const value = reply.value as { questions?: unknown; readings?: unknown; candidates?: unknown };
    const debug = parseDebug(value);
    const entries = value.questions;
    if (!Array.isArray(entries)) {
      return { ...fail("Model reply is missing a questions array", debug), selectedCards: ids, degenerate: true };
    }
    const questions = normalizeQuestions(entries, new Set(ids), maxQuestions);
    return {
      clear: questions.length === 0,
      questions,
      types,
      selectedCards: ids,
      ...(debug === undefined ? {} : { debug }),
      degenerate: questions.length === 0 && (entries.length > 0 || malformedDebug(value)),
    };
  };

  const { degenerate, ...first } = await ask(selected);
  // Collapse guard. With the card list in context the model sometimes breaks its own format
  // (a candidate object inside "readings", every question invalid) and asks nothing: 9 of 90
  // card-guided calls vs 2 of 90 without cards in the 2026-12-09 evals, and each one lost to
  // asking. One retry without the cards, only when that happens, recovers those prompts.
  if (!degenerate || selected.length === 0 || opts.fallbackWithoutCards === false || opts.signal?.aborted) {
    return first;
  }
  const { degenerate: stillBroken, ...retry } = await ask([]);
  if (stillBroken) return first;
  return { ...retry, fallback: "no-cards" };
}

// Readings must be plain strings; an object in there (seen: a whole candidate) means the model
// lost the format. An empty candidates list alone is a legitimate "nothing to ask".
function malformedDebug(value: { readings?: unknown }): boolean {
  return Array.isArray(value.readings) && value.readings.some((reading) => typeof reading !== "string");
}

// The keyword classifier is right only about half the time (28/60 on the eval set), so elicit mode hands the
// model the whole intake checklist (~50 short cards), detected types first, and lets it pick. Pass
// `candidates` to cap the list.
function rankAll<T extends { id: string; task_types: TaskType[]; weight: number }>(
  cards: T[],
  types: TaskType[],
  max?: number,
): T[] {
  const order = [...types, ...TASK_TYPES.filter((type) => !types.includes(type))];
  return selectCards(cards, order, max ?? cards.length);
}
