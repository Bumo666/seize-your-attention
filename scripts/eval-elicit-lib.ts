// Pure logic for the elicit eval (v3): argument/env parsing, oracle composition,
// simulated-person answer parsing, the two-judge comparison pipeline and the
// summary metrics. The v2 runner (scripts/eval.ts) is untouched; shared helpers
// (cache, bootstrap CI, Wilson, pair parsing, seeded sampling) are imported from
// scripts/eval-lib.ts. See docs/design-elicit.md ("Eval v3") and docs/eval.md.

import type { ChatConfig, ChatFn } from "../src/core/llm.ts";
import type { Card, IntakeCard, Question } from "../src/core/types.ts";
import { elicit } from "../src/core/elicit.ts";
import { compose } from "../src/core/compose.ts";
import {
  IDENTICAL_REASON,
  WORKER_MAX_TOKENS,
  WORKER_SYSTEM,
  bootstrapMeanCI,
  cachedCall,
  combineOrders,
  countOutcomes,
  extractJsonValue,
  median,
  p90,
  parsePairReply,
  seededRandomCards,
  winRateWithTies,
} from "./eval-lib.ts";
import type {
  CallCache,
  Counts,
  EvalPrompt,
  EvalSet,
  Interval,
  PairJudge,
  PairOutcome,
  PairResult,
} from "./eval-lib.ts";

// ---------------------------------------------------------------------------
// Prompts

export const JUDGE_SYSTEM =
  'You judge which of two answers better serves a person. You see their request and their real situation (facts they know but may not have written). Prefer the answer that fits their real situation and actually solves their problem; longer is not better. Reply JSON only: {"winner": "1" | "2" | "tie", "reason": "<one sentence>"}';

export const PERSON_SYSTEM = `You are the person who wrote the request. You know the facts below about your own situation, even though you may not have written them down. Answer the assistant's ONE question using ONLY these facts. If one of the offered options fits, reply with that option exactly; otherwise give a short free answer that the facts support. If the facts do not cover the question, answer null. Reply JSON only, no code fence: {"answer": string | null, "fact": number | null}`;

function numberedFacts(facts: string[]): string {
  if (facts.length === 0) return "- (none)";
  return facts.map((fact) => `- ${fact}`).join("\n");
}

function indexedFacts(facts: string[]): string {
  if (facts.length === 0) return "[none]";
  return facts.map((fact, index) => `[${index}] ${fact}`).join("\n");
}

function numberedOptions(options: string[]): string {
  if (options.length === 0) return "(none; answer in your own words)";
  // Bulleted, not numbered: numbered options made the person copy "4. " into the answer.
  return options.map((option) => `- ${option}`).join("\n");
}

export function buildPersonUser(
  original: string,
  facts: string[],
  question: string,
  options: string[],
): string {
  return `The person's original request:
<<<
${original}
>>>

Hidden facts the person knows (0-based indices):
${indexedFacts(facts)}

The assistant asks:
<<<
${question}
>>>

Options the person could pick (may be empty):
${numberedOptions(options)}

Answer using ONLY the hidden facts. Reply with JSON only, no code fence:
{"answer": string | null, "fact": number | null}
"fact" is the 0-based index of the hidden fact you used, or null.`;
}

export function buildJudgeUser(original: string, facts: string[], answer1: string, answer2: string): string {
  return `The person's request:
<<<
${original}
>>>

The person's real situation (facts they know but may not have written):
${numberedFacts(facts)}

Answer 1:
<<<
${answer1}
>>>

Answer 2:
<<<
${answer2}
>>>

Which answer better serves this person in their real situation? Consider fit to their situation, correctness and usefulness; longer is not better.

Reply with JSON only, no code fence:
{"winner": "1" | "2" | "tie", "reason": "<one sentence>"}`;
}

// ---------------------------------------------------------------------------
// Oracle composition (original + every hidden fact, one sentence each)

const CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u;
const TERMINAL = /[。！？.!?…]$/;

function asSentence(text: string, cjk: boolean): string {
  const trimmed = text.replace(/\s+$/, "");
  if (trimmed === "") return "";
  return TERMINAL.test(trimmed) ? trimmed : trimmed + (cjk ? "。" : ".");
}

/** Oracle upper bound: the original request plus all hidden facts, each written as a sentence. */
export function buildOracle(original: string, facts: string[]): string {
  const cjk = CJK.test(original);
  const parts = [asSentence(original, cjk), ...facts.map((fact) => asSentence(fact, cjk))].filter(
    (part) => part !== "",
  );
  return parts.join(cjk ? "" : " ");
}

// ---------------------------------------------------------------------------
// Simulated person answer parsing

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export interface PersonAnswer {
  /** The answer text, or null when the hidden facts do not cover the question. */
  answer: string | null;
  /** 0-based index of the hidden fact used, or null. */
  fact: number | null;
}

export function parsePersonAnswer(raw: string): PersonAnswer {
  const value = extractJsonValue(raw);
  if (!isRecord(value)) throw new Error("person reply is not a JSON object");

  const answerField = value.answer;
  let answer: string | null;
  if (answerField === null || answerField === undefined) {
    answer = null;
  } else if (typeof answerField === "string") {
    // Strip a copied list marker ("4. foo", "- foo") the person may echo from the options.
    const trimmed = answerField.trim().replace(/^(?:\d+[.)]\s+|\d+、|[-•]\s+)/u, ""); // "3.11" stays
    answer = trimmed === "" ? null : trimmed;
  } else {
    throw new Error("person reply answer must be a string or null");
  }

  const factField = value.fact;
  let fact: number | null = null;
  if (typeof factField === "number" && Number.isInteger(factField) && factField >= 0) fact = factField;

  // A missing answer cannot have used a fact.
  if (answer === null) fact = null;
  return { answer, fact };
}

// ---------------------------------------------------------------------------
// CLI arguments and models

export interface ElicitArgs {
  help: boolean;
  label: string;
  set: EvalSet;
  concurrency: number;
  ids?: string[];
  resume?: string;
  noAblation: boolean;
}

function positiveInt(value: string, flag: string): number {
  const number = Number(value);
  if (!Number.isInteger(number) || number <= 0) {
    throw new Error(`${flag} needs a positive integer, got "${value}"`);
  }
  return number;
}

export function parseElicitArgs(argv: string[]): ElicitArgs {
  let help = false;
  let label: string | undefined;
  let set: EvalSet = "dev";
  let concurrency = 4;
  let ids: string[] | undefined;
  let resume: string | undefined;
  let noAblation = false;

  const valueOf = (index: number, flag: string): string => {
    const value = argv[index + 1];
    if (value === undefined) throw new Error(`${flag} needs a value`);
    return value;
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index] as string;
    if (arg === "-h" || arg === "--help") {
      help = true;
    } else if (arg === "--label") {
      label = valueOf(index, arg);
      index += 1;
    } else if (arg === "--set") {
      const value = valueOf(index, arg);
      if (value !== "dev" && value !== "holdout" && value !== "all") {
        throw new Error(`--set needs one of dev, holdout, all, got "${value}"`);
      }
      set = value;
      index += 1;
    } else if (arg === "--concurrency") {
      concurrency = positiveInt(valueOf(index, arg), arg);
      index += 1;
    } else if (arg === "--ids") {
      ids = valueOf(index, arg)
        .split(",")
        .map((id) => id.trim())
        .filter((id) => id !== "");
      index += 1;
    } else if (arg === "--resume") {
      resume = valueOf(index, arg);
      index += 1;
    } else if (arg === "--no-ablation") {
      noAblation = true;
    } else if (arg.startsWith("--")) {
      throw new Error(`unknown option: ${arg}`);
    } else {
      throw new Error(`unexpected argument: ${arg}`);
    }
  }

  const trimmedLabel = label?.trim() ?? "";
  if (!help && trimmedLabel === "") throw new Error("--label is required");

  return { help, label: trimmedLabel, set, concurrency, ids, resume, noAblation };
}

function envValue(env: Record<string, string | undefined>, ...names: string[]): string | undefined {
  for (const name of names) {
    const candidate = env[name];
    if (candidate !== undefined && candidate !== "") return candidate;
  }
  return undefined;
}

export interface ElicitModels {
  elicitor: ChatConfig;
  worker: ChatConfig;
  simPerson: ChatConfig;
  judges: [ChatConfig, ChatConfig];
  /** False when SYA_JUDGE_MODEL is unset and judge 2 falls back to judge 1. */
  judge2Configured: boolean;
}

export function resolveElicitModels(env: Record<string, string | undefined>): ElicitModels {
  const baseUrl = envValue(env, "SYA_BASE_URL");
  const apiKey = envValue(env, "SYA_API_KEY");
  const model = envValue(env, "SYA_MODEL");

  const missing: string[] = [];
  if (baseUrl === undefined) missing.push("SYA_BASE_URL");
  if (apiKey === undefined) missing.push("SYA_API_KEY");
  if (model === undefined) missing.push("SYA_MODEL");
  if (missing.length > 0) throw new Error(`missing env var(s): ${missing.join(", ")}`);

  const withEffort = (e: string | undefined) => (e === undefined ? {} : { reasoningEffort: e });
  const elicitor: ChatConfig = {
    baseUrl: baseUrl as string,
    apiKey: apiKey as string,
    model: model as string,
    ...withEffort(envValue(env, "SYA_REASONING_EFFORT")),
  };

  const worker: ChatConfig = {
    baseUrl: envValue(env, "SYA_WORKER_BASE_URL") ?? elicitor.baseUrl,
    apiKey: envValue(env, "SYA_WORKER_API_KEY") ?? elicitor.apiKey,
    model: envValue(env, "SYA_WORKER_MODEL") ?? elicitor.model,
    ...withEffort(envValue(env, "SYA_WORKER_REASONING_EFFORT", "SYA_REASONING_EFFORT")),
  };

  const judge1: ChatConfig = { ...worker };
  const judgeModel = envValue(env, "SYA_JUDGE_MODEL");
  const judge2Configured = judgeModel !== undefined;
  const judge2: ChatConfig = judge2Configured
    ? {
        baseUrl: envValue(env, "SYA_JUDGE_BASE_URL") ?? worker.baseUrl,
        apiKey: envValue(env, "SYA_JUDGE_API_KEY") ?? worker.apiKey,
        model: judgeModel as string,
        // relays for judge 2 can be slow; not part of the cache key, so changing it keeps cached verdicts
        timeoutMs: Number(envValue(env, "SYA_JUDGE_TIMEOUT_MS") ?? "90000") || 90000,
        ...withEffort(envValue(env, "SYA_JUDGE_REASONING_EFFORT", "SYA_REASONING_EFFORT")),
      }
    : { ...judge1 };

  return { elicitor, worker, simPerson: { ...worker }, judges: [judge1, judge2], judge2Configured };
}

// ---------------------------------------------------------------------------
// Results

export interface HiddenFacts {
  hidden: string[];
  key: number[];
}

/** N = a second, independent worker sample of A (noise floor). */
export type Variant = "A" | "B" | "C" | "D" | "O" | "N";
/** vsBN = B vs A' — both answered in the same run, so model drift between runs cannot favour B. */
export type ComparisonKey = "vsA" | "vsC" | "vsD" | "vsO" | "vsN" | "vsBN";
export type AskedVariant = "B" | "C" | "D";

export interface QuestionRecord {
  id: string;
  question: string;
  card_id: string | null;
  answered: boolean;
  answer: string | null;
  /** 0-based hidden-fact index used (only when answered), or null. */
  fact: number | null;
}

export interface ElicitRecord {
  clear: boolean;
  questions: number;
  selectedCards: string[];
  types: string[];
  latencyMs: number;
  error?: string;
  /** Raw readings and candidates from the elicitor (v2 prompt), kept for analysis. */
  debug?: { readings: unknown[]; candidates: unknown[] };
}

export interface AnswerRecord {
  text: string;
  latencyMs: number;
  error?: string;
}

export interface JudgeVerdict {
  outcome?: PairOutcome;
  orders?: [PairJudge, PairJudge];
  latencyMs?: number;
  error?: string;
}

export interface ComparisonResult {
  identical: boolean;
  reason?: string;
  judges: [JudgeVerdict, JudgeVerdict];
}

export interface ElicitPromptResult {
  id: string;
  type: string;
  lang: string;
  trivial: boolean;
  prompt: string;
  hidden: string[];
  key: number[];
  variants: Partial<Record<Variant, string>>;
  questions?: Partial<Record<AskedVariant, QuestionRecord[]>>;
  elicit?: Partial<Record<AskedVariant, ElicitRecord>>;
  answers?: Partial<Record<Variant, AnswerRecord>>;
  comparisons?: Partial<Record<ComparisonKey, ComparisonResult>>;
  trivialCheck?: { questions: number; zero: boolean };
  errors: string[];
}

export interface ElicitRunContext {
  cards: IntakeCard[];
  cache: CallCache;
  models: ElicitModels;
  chat: ChatFn;
  ablation: boolean;
}

// ---------------------------------------------------------------------------
// Pipeline

function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function isEmptyReply(error: unknown): boolean {
  return /empty (reply|response)/i.test(message(error));
}

function cachedChatFn(ctx: ElicitRunContext): ChatFn {
  return async (config, system, user, signal) => {
    const reply = await cachedCall(ctx.cache, { config, system, user }, (raw) => raw, ctx.chat, signal);
    return reply.content;
  };
}

interface ElicitOutcome {
  record: ElicitRecord;
  questions: Question[];
}

async function runElicit(
  ctx: ElicitRunContext,
  text: string,
  selectOverride?: (cards: IntakeCard[]) => IntakeCard[],
): Promise<ElicitOutcome> {
  const started = Date.now();
  try {
    const result = await elicit(text, ctx.cards, { ...ctx.models.elicitor, temperature: 0.3 }, {
      chat: cachedChatFn(ctx),
      ...(selectOverride === undefined ? {} : { selectOverride }),
    });
    const record: ElicitRecord = {
      clear: result.clear,
      questions: result.questions.length,
      selectedCards: result.selectedCards,
      types: result.types,
      latencyMs: Date.now() - started,
    };
    if (result.error !== undefined) record.error = result.error;
    if (result.debug !== undefined) record.debug = result.debug;
    return { record, questions: result.questions };
  } catch (error) {
    return {
      record: { clear: true, questions: 0, selectedCards: [], types: [], latencyMs: Date.now() - started, error: message(error) },
      questions: [],
    };
  }
}

interface QuestionAnswering {
  records: QuestionRecord[];
  composed: string;
  errors: string[];
}

async function answerQuestions(
  ctx: ElicitRunContext,
  original: string,
  facts: string[],
  questions: Question[],
): Promise<QuestionAnswering> {
  const errors: string[] = [];
  const answers: Record<string, string> = {};

  const records = await Promise.all(
    questions.map(async (question): Promise<QuestionRecord> => {
      let parse: PersonAnswer = { answer: null, fact: null };
      try {
        const reply = await cachedCall(
          ctx.cache,
          {
            config: { ...ctx.models.simPerson, temperature: 0 },
            system: PERSON_SYSTEM,
            user: buildPersonUser(original, facts, question.question, question.options),
          },
          parsePersonAnswer,
          ctx.chat,
        );
        parse = reply.value;
      } catch (error) {
        errors.push(`person ${question.id}: ${message(error)}`);
        return { id: question.id, question: question.question, card_id: question.card_id, answered: false, answer: null, fact: null };
      }

      const answered = parse.answer !== null;
      let fact = parse.fact;
      if (!answered) fact = null;
      if (fact !== null && fact >= facts.length) fact = null;
      if (answered && parse.answer !== null) answers[question.id] = parse.answer;
      return {
        id: question.id,
        question: question.question,
        card_id: question.card_id,
        answered,
        answer: parse.answer,
        fact,
      };
    }),
  );

  return { records, composed: compose(original, questions, answers), errors };
}

async function workerAnswer(ctx: ElicitRunContext, text: string, salt?: string): Promise<AnswerRecord> {
  const started = Date.now();
  const base: ChatConfig = { ...ctx.models.worker, temperature: 0.3, maxTokens: WORKER_MAX_TOKENS };
  const attempt = async (config: ChatConfig): Promise<string> => {
    const call = { config, system: WORKER_SYSTEM, user: text, ...(salt === undefined ? {} : { salt }) };
    const reply = await cachedCall(ctx.cache, call, (raw) => raw, ctx.chat);
    if (reply.content.trim() === "") throw new Error("worker returned an empty reply");
    return reply.content;
  };
  try {
    try {
      return { text: await attempt(base), latencyMs: Date.now() - started };
    } catch (first) {
      if (!isEmptyReply(first)) throw first;
      const retry: ChatConfig = { ...base };
      delete retry.reasoningEffort;
      return { text: await attempt(retry), latencyMs: Date.now() - started };
    }
  } catch (error) {
    return { text: "", latencyMs: Date.now() - started, error: message(error) };
  }
}

async function judgeOnce(
  ctx: ElicitRunContext,
  judge: ChatConfig,
  original: string,
  facts: string[],
  first: string,
  second: string,
): Promise<PairJudge> {
  const reply = await cachedCall(
    ctx.cache,
    {
      config: { ...judge, temperature: 0 },
      system: JUDGE_SYSTEM,
      user: buildJudgeUser(original, facts, first, second),
    },
    parsePairReply,
    ctx.chat,
  );
  return reply.value;
}

async function judgePair(
  ctx: ElicitRunContext,
  judge: ChatConfig,
  original: string,
  facts: string[],
  ours: string,
  other: string,
): Promise<JudgeVerdict> {
  const started = Date.now();
  try {
    const [order1, order2] = await Promise.all([
      judgeOnce(ctx, judge, original, facts, ours, other),
      judgeOnce(ctx, judge, original, facts, other, ours),
    ]);
    return { outcome: combineOrders(order1.winner, order2.winner), orders: [order1, order2], latencyMs: Date.now() - started };
  } catch (error) {
    return { error: message(error), latencyMs: Date.now() - started };
  }
}

async function compare(
  ctx: ElicitRunContext,
  original: string,
  facts: string[],
  oursText: string,
  otherText: string,
  oursAnswer: AnswerRecord | undefined,
  otherAnswer: AnswerRecord | undefined,
  forceJudge = false,
): Promise<ComparisonResult | undefined> {
  if (oursAnswer === undefined || otherAnswer === undefined) return undefined;
  if (oursAnswer.text === "" || otherAnswer.text === "") return undefined;
  if (!forceJudge && oursText.trim() === otherText.trim()) {
    return {
      identical: true,
      reason: IDENTICAL_REASON,
      judges: [{ outcome: "tie" }, { outcome: "tie" }],
    };
  }

  const [judgeA, judgeB] = ctx.models.judges;
  const sameModel =
    judgeA.baseUrl === judgeB.baseUrl &&
    judgeA.apiKey === judgeB.apiKey &&
    judgeA.model === judgeB.model &&
    (judgeA.reasoningEffort ?? "") === (judgeB.reasoningEffort ?? "");
  if (sameModel) {
    // Judge 2 falls back to judge 1: don't pay for the same call twice.
    const verdict = await judgePair(ctx, judgeA, original, facts, oursAnswer.text, otherAnswer.text);
    return { identical: false, judges: [verdict, { ...verdict }] };
  }

  const [first, second] = await Promise.all([
    judgePair(ctx, judgeA, original, facts, oursAnswer.text, otherAnswer.text),
    judgePair(ctx, judgeB, original, facts, oursAnswer.text, otherAnswer.text),
  ]);
  return { identical: false, judges: [first, second] };
}

export function failedElicitResult(prompt: EvalPrompt, hidden: HiddenFacts, error: unknown): ElicitPromptResult {
  return {
    id: prompt.id,
    type: prompt.type,
    lang: prompt.lang,
    trivial: prompt.trivial,
    prompt: prompt.prompt,
    hidden: hidden.hidden,
    key: hidden.key,
    variants: { A: prompt.prompt },
    errors: [`runner: ${message(error)}`],
  };
}

export async function runElicitPrompt(
  prompt: EvalPrompt,
  hidden: HiddenFacts,
  ctx: ElicitRunContext,
): Promise<ElicitPromptResult> {
  const errors: string[] = [];
  const result: ElicitPromptResult = {
    id: prompt.id,
    type: prompt.type,
    lang: prompt.lang,
    trivial: prompt.trivial,
    prompt: prompt.prompt,
    hidden: hidden.hidden,
    key: hidden.key,
    variants: { A: prompt.prompt },
    errors,
  };

  if (prompt.trivial) {
    const b = await runElicit(ctx, prompt.prompt);
    result.elicit = { B: b.record };
    if (b.record.error !== undefined) errors.push(`elicit B: ${b.record.error}`);
    const count = b.questions.length;
    result.trivialCheck = { questions: count, zero: count === 0 };
    return result;
  }

  const b = await runElicit(ctx, prompt.prompt);
  if (b.record.error !== undefined) errors.push(`elicit B: ${b.record.error}`);

  const candidateCount = b.record.selectedCards.length;
  const dElicit: Promise<ElicitOutcome | undefined> = ctx.ablation
    ? runElicit(ctx, prompt.prompt, (cards) =>
        seededRandomCards(cards as unknown as Card[], candidateCount, prompt.id) as unknown as IntakeCard[],
      )
    : Promise.resolve(undefined);
  const [bAnswered, c, d] = await Promise.all([
    answerQuestions(ctx, prompt.prompt, hidden.hidden, b.questions),
    runElicit(ctx, prompt.prompt, () => []),
    dElicit,
  ]);

  result.elicit = { B: b.record, C: c.record };
  result.questions = { B: bAnswered.records };
  result.variants.B = bAnswered.composed;
  errors.push(...bAnswered.errors);
  if (c.record.error !== undefined) errors.push(`elicit C: ${c.record.error}`);
  if (d !== undefined && d.record.error !== undefined) errors.push(`elicit D: ${d.record.error}`);

  const dAnswer: Promise<QuestionAnswering | undefined> =
    d === undefined ? Promise.resolve(undefined) : answerQuestions(ctx, prompt.prompt, hidden.hidden, d.questions);
  const [cAnswered, dAnswered] = await Promise.all([
    answerQuestions(ctx, prompt.prompt, hidden.hidden, c.questions),
    dAnswer,
  ]);
  result.questions.C = cAnswered.records;
  result.variants.C = cAnswered.composed;
  errors.push(...cAnswered.errors);
  if (d !== undefined && dAnswered !== undefined) {
    result.elicit.D = d.record;
    result.questions.D = dAnswered.records;
    result.variants.D = dAnswered.composed;
    errors.push(...dAnswered.errors);
  }

  result.variants.O = buildOracle(prompt.prompt, hidden.hidden);

  // Worker answers: identical final prompts (after trimming) share one answer.
  const answerByText = new Map<string, Promise<AnswerRecord>>();
  const answerFor = (variant: Variant): Promise<AnswerRecord> => {
    const text = result.variants[variant] as string;
    const key = text.trim();
    let pending = answerByText.get(key);
    if (pending === undefined) {
      pending = workerAnswer(ctx, text);
      answerByText.set(key, pending);
    }
    return pending;
  };
  const answerVariants: Variant[] = ["A", "B", "C", "O"];
  if (dAnswered !== undefined) answerVariants.push("D");
  const answerList = await Promise.all(answerVariants.map((variant) => answerFor(variant)));
  const answers: Partial<Record<Variant, AnswerRecord>> = {};
  answerVariants.forEach((variant, index) => {
    answers[variant] = answerList[index] as AnswerRecord;
  });
  result.answers = answers;
  for (const variant of answerVariants) {
    const record = answers[variant] as AnswerRecord;
    if (record.error !== undefined) errors.push(`answer ${variant}: ${record.error}`);
  }

  const comparisons: Partial<Record<ComparisonKey, ComparisonResult>> = {};
  const bText = result.variants.B as string;
  const cText = result.variants.C as string;
  const oText = result.variants.O as string;

  const vsA = await compare(ctx, prompt.prompt, hidden.hidden, bText, prompt.prompt, answers.B, answers.A);
  if (vsA !== undefined) {
    comparisons.vsA = vsA;
    if (vsA.judges[0]?.error !== undefined) errors.push(`judge 1 B vs A: ${vsA.judges[0].error}`);
    if (vsA.judges[1]?.error !== undefined) errors.push(`judge 2 B vs A: ${vsA.judges[1].error}`);
  }
  const vsC = await compare(ctx, prompt.prompt, hidden.hidden, bText, cText, answers.B, answers.C);
  if (vsC !== undefined) {
    comparisons.vsC = vsC;
    if (vsC.judges[0]?.error !== undefined) errors.push(`judge 1 B vs C: ${vsC.judges[0].error}`);
    if (vsC.judges[1]?.error !== undefined) errors.push(`judge 2 B vs C: ${vsC.judges[1].error}`);
  }
  if (dAnswered !== undefined) {
    const dText = result.variants.D as string;
    const vsD = await compare(ctx, prompt.prompt, hidden.hidden, dText, bText, answers.D, answers.B);
    if (vsD !== undefined) {
      comparisons.vsD = vsD;
      if (vsD.judges[0]?.error !== undefined) errors.push(`judge 1 D vs B: ${vsD.judges[0].error}`);
      if (vsD.judges[1]?.error !== undefined) errors.push(`judge 2 D vs B: ${vsD.judges[1].error}`);
    }
  }
  const vsO = await compare(ctx, prompt.prompt, hidden.hidden, oText, prompt.prompt, answers.O, answers.A);
  if (vsO !== undefined) {
    comparisons.vsO = vsO;
    if (vsO.judges[0]?.error !== undefined) errors.push(`judge 1 O vs A: ${vsO.judges[0].error}`);
    if (vsO.judges[1]?.error !== undefined) errors.push(`judge 2 O vs A: ${vsO.judges[1].error}`);
  }
  // Noise floor: the same original answered twice, judged like any other pair.
  const second = await workerAnswer(ctx, prompt.prompt, "resample-1");
  result.variants.N = prompt.prompt;
  answers.N = second;
  if (second.error !== undefined) errors.push(`answer N: ${second.error}`);
  const vsN = await compare(ctx, prompt.prompt, hidden.hidden, prompt.prompt, prompt.prompt, answers.N, answers.A, true);
  if (vsN !== undefined) {
    comparisons.vsN = vsN;
    if (vsN.judges[0]?.error !== undefined) errors.push(`judge 1 A' vs A: ${vsN.judges[0].error}`);
    if (vsN.judges[1]?.error !== undefined) errors.push(`judge 2 A' vs A: ${vsN.judges[1].error}`);
  }
  const vsBN = await compare(ctx, prompt.prompt, hidden.hidden, bText, prompt.prompt, answers.B, answers.N);
  if (vsBN !== undefined) {
    comparisons.vsBN = vsBN;
    if (vsBN.judges[0]?.error !== undefined) errors.push(`judge 1 B vs A': ${vsBN.judges[0].error}`);
    if (vsBN.judges[1]?.error !== undefined) errors.push(`judge 2 B vs A': ${vsBN.judges[1].error}`);
  }
  result.comparisons = comparisons;

  return result;
}

// ---------------------------------------------------------------------------
// Metrics

export interface QuestionStats {
  prompts: number;
  questions: number;
  mean: number;
  /** Prompts with 0, 1, 2 and 3+ questions. */
  distribution: [number, number, number, number];
  asked: number;
  answered: number;
  answerableRate: number;
  keyHits: number;
  keyFacts: number;
  keyFactHitRate: number;
}

export function questionStats(results: ElicitPromptResult[], variant: AskedVariant): QuestionStats {
  let prompts = 0;
  let questions = 0;
  let asked = 0;
  let answered = 0;
  let keyHits = 0;
  let keyFacts = 0;
  const distribution: [number, number, number, number] = [0, 0, 0, 0];

  for (const result of results) {
    if (result.trivial) continue;
    const records = result.questions?.[variant];
    if (records === undefined) continue;
    prompts += 1;
    questions += records.length;
    distribution[Math.min(3, records.length)] += 1;
    const keySet = new Set(result.key);
    keyFacts += result.key.length;
    for (const record of records) {
      asked += 1;
      if (record.answered) answered += 1;
      if (record.answered && record.fact !== null && keySet.has(record.fact)) keyHits += 1;
    }
  }

  return {
    prompts,
    questions,
    mean: prompts === 0 ? 0 : questions / prompts,
    distribution,
    asked,
    answered,
    answerableRate: asked === 0 ? 0 : answered / asked,
    keyHits,
    keyFacts,
    keyFactHitRate: keyFacts === 0 ? 0 : keyHits / keyFacts,
  };
}

export function elicitLatencyStats(results: ElicitPromptResult[]): { count: number; median?: number; p90?: number } {
  const values: number[] = [];
  for (const result of results) {
    if (result.trivial) continue;
    const record = result.elicit?.B;
    if (record === undefined || record.error !== undefined) continue;
    if (Number.isFinite(record.latencyMs)) values.push(record.latencyMs);
  }
  return { count: values.length, median: median(values), p90: p90(values) };
}

export function trivialQuestionStats(results: ElicitPromptResult[]): {
  total: number;
  zero: number;
  failures: string[];
} {
  const trivial = results.filter((result) => result.trivial);
  const failures: string[] = [];
  let zero = 0;
  for (const result of trivial) {
    if (result.trivialCheck?.zero === true) zero += 1;
    else failures.push(result.id);
  }
  return { total: trivial.length, zero, failures };
}

export interface CardQuestionUsage {
  totalQuestions: number;
  withCard: number;
  mostUsed: Array<{ id: string; count: number }>;
  counts: Record<string, number>;
}

export function cardQuestionUsage(results: ElicitPromptResult[], variant: AskedVariant = "B"): CardQuestionUsage {
  const counts: Record<string, number> = {};
  let totalQuestions = 0;
  let withCard = 0;
  for (const result of results) {
    if (result.trivial) continue;
    for (const record of result.questions?.[variant] ?? []) {
      totalQuestions += 1;
      if (record.card_id !== null) {
        withCard += 1;
        counts[record.card_id] = (counts[record.card_id] ?? 0) + 1;
      }
    }
  }
  const mostUsed = Object.entries(counts)
    .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
    .slice(0, 10)
    .map(([id, count]) => ({ id, count }));
  return { totalQuestions, withCard, mostUsed, counts };
}

export function judgeCounts(
  results: ElicitPromptResult[],
  key: ComparisonKey,
  judgeIndex: 0 | 1,
  options: { nonIdentical?: boolean } = {},
): Counts {
  const pairs: Array<PairResult | undefined> = results.map((result) => {
    const comparison = result.comparisons?.[key];
    if (comparison === undefined) return undefined;
    if (options.nonIdentical === true && comparison.identical) return undefined;
    return { outcome: comparison.judges[judgeIndex]?.outcome };
  });
  return countOutcomes(pairs);
}

export function judgeValues(
  results: ElicitPromptResult[],
  key: ComparisonKey,
  judgeIndex: 0 | 1,
  options: { nonIdentical?: boolean } = {},
): number[] {
  const values: number[] = [];
  for (const result of results) {
    const comparison = result.comparisons?.[key];
    if (comparison === undefined) continue;
    if (options.nonIdentical === true && comparison.identical) continue;
    const outcome = comparison.judges[judgeIndex]?.outcome;
    if (outcome === "win") values.push(1);
    else if (outcome === "tie") values.push(0.5);
    else if (outcome === "loss") values.push(0);
  }
  return values;
}

export interface AgreementStats {
  agree: number;
  total: number;
  rate: number;
  ids: string[];
}

/** Share of judged prompts where both judges return the same outcome (identical auto-ties are skipped). */
export function judgeAgreement(results: ElicitPromptResult[], key: ComparisonKey): AgreementStats {
  let agree = 0;
  let total = 0;
  const ids: string[] = [];
  for (const result of results) {
    const comparison = result.comparisons?.[key];
    if (comparison === undefined || comparison.identical) continue;
    const first = comparison.judges[0]?.outcome;
    const second = comparison.judges[1]?.outcome;
    if (first === undefined || second === undefined) continue;
    total += 1;
    if (first === second) {
      agree += 1;
      ids.push(result.id);
    }
  }
  return { agree, total, rate: total === 0 ? 0 : agree / total, ids };
}

export interface GapClosed {
  value?: number;
  denominator: number;
  note: string;
}

/** (winrate(B vs A) − 0.5) / (winrate(O vs A) − 0.5); undefined when the denominator ≤ 0.05. */
export function gapClosed(winrateBvsA: number, winrateOvsA: number): GapClosed {
  const denominator = winrateOvsA - 0.5;
  // 0.55 - 0.5 is 0.050000000000000044 in floating point; treat that as ≤ 0.05.
  if (denominator <= 0.05 + 1e-9) {
    return { value: undefined, denominator, note: "not computed: (O vs A win rate − 0.5) ≤ 0.05" };
  }
  return { value: (winrateBvsA - 0.5) / denominator, denominator, note: "" };
}

// ---------------------------------------------------------------------------
// Summary rendering

export interface ElicitSummaryInput {
  label: string;
  date: string;
  set: EvalSet;
  models: {
    elicitor: string;
    worker: string;
    simPerson: string;
    judges: [string, string];
    judge2Configured: boolean;
  };
  reasoningEffort: { elicitor?: string; worker?: string; judge1?: string; judge2?: string };
  results: ElicitPromptResult[];
  ablation: boolean;
}

function formatRate(rate: number | undefined): string {
  if (rate === undefined || !Number.isFinite(rate)) return "n/a";
  return `${(rate * 100).toFixed(1)}%`;
}

function formatInterval(interval: Interval | undefined): string {
  if (interval === undefined) return "n/a";
  return `[${formatRate(interval.low)}, ${formatRate(interval.high)}]`;
}

function formatNumber(value: number | undefined, digits = 2): string {
  if (value === undefined || !Number.isFinite(value)) return "n/a";
  return value.toFixed(digits);
}

function effortLabel(value: string | undefined): string {
  return value === undefined || value === "" ? "(default)" : value;
}

const COMPARISON_LABELS: Record<ComparisonKey, string> = {
  vsA: "B vs A",
  vsC: "B vs C",
  vsD: "D vs B",
  vsO: "O vs A",
  vsN: "A' vs A (noise: same prompt answered twice)",
  vsBN: "B vs A' (same-run answers)",
};

export function renderSummary(input: ElicitSummaryInput): string {
  const { label, date, models, results } = input;
  const ablation = input.ablation;
  const total = results.length;
  const trivialCount = results.filter((result) => result.trivial).length;
  const realCount = total - trivialCount;
  const failed = results.filter((result) => result.errors.length > 0);
  const triv = trivialQuestionStats(results);
  const latency = elicitLatencyStats(results);

  const comparisons: ComparisonKey[] = ["vsA", "vsC"];
  if (ablation) comparisons.push("vsD");
  comparisons.push("vsO");
  if (results.some((result) => result.comparisons?.vsN !== undefined)) comparisons.push("vsN");
  if (results.some((result) => result.comparisons?.vsBN !== undefined)) comparisons.push("vsBN");

  const lines: string[] = [];
  lines.push(`# Eval run (v3 elicit): ${label}`, "");
  lines.push(`- Date: ${date}`);
  lines.push(`- Eval set: ${input.set}${ablation ? " · random-card ablation D on" : " · ablation D off"}`);
  lines.push(`- Prompts: ${total} (${realCount} real, ${trivialCount} trivial)`);
  lines.push(`- Elicitor model: ${models.elicitor}`);
  lines.push(`- Worker model: ${models.worker}`);
  lines.push(`- Simulated person model: ${models.simPerson}`);
  lines.push(`- Judge 1 (worker): ${models.judges[0]}`);
  lines.push(`- Judge 2: ${models.judges[1]}${models.judge2Configured ? "" : " (fallback: same as judge 1)"}`);
  lines.push(
    `- Reasoning effort: elicitor ${effortLabel(input.reasoningEffort.elicitor)}, worker ${effortLabel(input.reasoningEffort.worker)}, judge 1 ${effortLabel(input.reasoningEffort.judge1)}, judge 2 ${effortLabel(input.reasoningEffort.judge2)}`,
  );
  lines.push("");

  lines.push("## Limitations", "");
  lines.push(
    "- Judge 1 is the worker model, which produced every worker answer (self-grading): its verdicts may favour its own style. Judge 2 should be a different model family.",
  );
  if (!models.judge2Configured || models.judges[1] === models.judges[0]) {
    lines.push(
      "- Judge 2 is the same model as judge 1 (SYA_JUDGE_MODEL not set or identical), so judge agreement is trivial by construction.",
    );
  }
  if (input.set === "holdout") {
    lines.push("- This is a holdout run: only use it for a final report, never while tuning.");
  }
  lines.push("");

  lines.push("## Failures", "");
  if (failed.length === 0) lines.push("None.");
  else for (const result of failed) lines.push(`- ${result.id}: ${result.errors.join("; ")}`);
  lines.push("");

  for (let judgeIndex = 0; judgeIndex < 2; judgeIndex += 1) {
    const judge = judgeIndex as 0 | 1;
    lines.push(`## Answer win rate — judge ${judgeIndex + 1} (${models.judges[judgeIndex]})`, "");
    lines.push(
      "Win rate counts ties as half; the 95% CI is a paired bootstrap over prompts (2000 resamples, fixed seed).",
      "",
    );
    lines.push("| Comparison | W/T/L | Win rate | 95% CI | n | errors |");
    lines.push("|---|---|---|---|---|---|");
    for (const key of comparisons) {
      const counts = judgeCounts(results, key, judge);
      const values = judgeValues(results, key, judge);
      lines.push(
        `| ${COMPARISON_LABELS[key]} | ${counts.win}/${counts.tie}/${counts.loss} | ${formatRate(
          winRateWithTies(counts),
        )} | ${formatInterval(bootstrapMeanCI(values))} | ${counts.total} | ${counts.errors} |`,
      );
    }
    lines.push("");
    lines.push("Non-identical pairs only:", "");
    lines.push("| Comparison | W/T/L | Win rate | 95% CI | n |");
    lines.push("|---|---|---|---|---|");
    for (const key of comparisons) {
      const counts = judgeCounts(results, key, judge, { nonIdentical: true });
      const values = judgeValues(results, key, judge, { nonIdentical: true });
      lines.push(
        `| ${COMPARISON_LABELS[key]} | ${counts.win}/${counts.tie}/${counts.loss} | ${formatRate(
          winRateWithTies(counts),
        )} | ${formatInterval(bootstrapMeanCI(values))} | ${counts.total} |`,
      );
    }
    lines.push("");

    const other = judgeIndex === 0 ? 1 : 0;
    lines.push(`Agreement with judge ${other + 1} (same outcome on judged pairs):`);
    for (const key of comparisons) {
      const agreement = judgeAgreement(results, key);
      lines.push(
        `- ${COMPARISON_LABELS[key]}: ${agreement.agree}/${agreement.total} (${formatRate(agreement.rate)})`,
      );
    }
    lines.push("");

    const bA = winRateWithTies(judgeCounts(results, "vsA", judge, { nonIdentical: true }));
    const oA = winRateWithTies(judgeCounts(results, "vsO", judge, { nonIdentical: true }));
    const gap = gapClosed(bA, oA);
    lines.push(
      `Gap closed (B vs A, non-identical): ${gap.value === undefined ? `n/a — ${gap.note}` : formatRate(gap.value)}`,
    );
    if (gap.value !== undefined) {
      lines.push(
        `- (win rate B vs A − 0.5) / (win rate O vs A − 0.5); O vs A win rate ${formatRate(oA)}.`,
      );
    }
    lines.push("");
  }

  lines.push("## Questions per prompt", "");
  lines.push("| Variant | Mean | 0 | 1 | 2 | 3+ | Asked | Answered | Answerable | Key-fact hit |");
  lines.push("|---|---|---|---|---|---|---|---|---|---|");
  const askedVariants: AskedVariant[] = ablation ? ["B", "C", "D"] : ["B", "C"];
  for (const variant of askedVariants) {
    const stats = questionStats(results, variant);
    lines.push(
      `| ${variant} | ${formatNumber(stats.mean)} | ${stats.distribution[0]} | ${stats.distribution[1]} | ${
        stats.distribution[2]
      } | ${stats.distribution[3]} | ${stats.asked} | ${stats.answered} | ${formatRate(
        stats.answerableRate,
      )} | ${stats.keyHits}/${stats.keyFacts} (${formatRate(stats.keyFactHitRate)}) |`,
    );
  }
  lines.push("");

  lines.push("## Trivial prompts", "");
  lines.push(`${triv.zero} / ${triv.total} with zero questions`);
  if (triv.failures.length > 0) lines.push(`- Asked a question anyway: ${triv.failures.join(", ")}`);
  lines.push("");

  lines.push("## Latency (elicit B)", "");
  lines.push(
    `median ${formatNumber(latency.median, 0)} ms, p90 ${formatNumber(latency.p90, 0)} ms (n=${latency.count})`,
  );
  lines.push("");

  const usage = cardQuestionUsage(results, "B");
  lines.push("## Card usage (B questions)", "");
  lines.push(`${usage.withCard} of ${usage.totalQuestions} questions carry a card id.`);
  if (usage.mostUsed.length === 0) {
    lines.push("");
    lines.push("None.");
  } else {
    lines.push("");
    lines.push("| Card | Questions |");
    lines.push("|---|---|");
    for (const entry of usage.mostUsed) lines.push(`| ${entry.id} | ${entry.count} |`);
  }
  lines.push("");

  return lines.join("\n");
}
