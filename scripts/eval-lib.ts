// Pure logic for the eval runner (P2b): argument/env parsing, judge-JSON
// parsing, verdict combination, metrics and summary rendering.
// No network and no file system here; scripts/eval.ts wires it to the models.

import { createHash } from "node:crypto";
import type { ChatConfig, ChatFn } from "../src/core/llm.ts";
import type { Card } from "../src/core/types.ts";
import { rewrite } from "../src/core/rewrite.ts";
import { buildSystemPrompt, buildUserMessage } from "../src/core/systemPrompt.ts";

export const BASELINE_SYSTEM =
  "You improve a request someone is about to send to an AI assistant. Keep their goal, scope and every detail they gave; never add new goals or decide matters of taste for them. Add only what would clearly help an expert do this exact task well. If the request is already clear or is casual chat, return it unchanged. Same language. Reply with the improved request only.";

export const WORKER_SYSTEM =
  "Answer the request. If it contains placeholders in [square brackets], assume reasonable values and say so in one line.";

export const INTENT_SYSTEM =
  "You check whether a rewritten request still asks for the same thing as the original. Separate new goals and scope from quality additions. Reply with JSON only, no code fence.";

export const PAIR_SYSTEM =
  "You compare two answers to the same request. Decide which answer better serves what the person actually asked for: correctness, usefulness and fit to their constraints. Longer is not better. Reply with JSON only, no code fence.";

export const PLACEHOLDER_SYSTEM =
  "You are the person who wrote the ORIGINAL request. The REWRITE contains placeholders in [square brackets]. Replace each placeholder with the most typical, plausible value consistent with the original request, as that person would. Change nothing else. Reply with the filled text only.";

/** Worker answers need room for long answers (research prompts); 1200 truncated them. */
export const WORKER_MAX_TOKENS = 3000;

export const IDENTICAL_REASON = "identical prompt";

const MAX_ATTEMPTS = 3;
const MAX_ABLATION_CARDS = 3;

export interface EvalPrompt {
  id: string;
  type: string;
  lang: string;
  trivial: boolean;
  prompt: string;
  must_keep: string[];
  must_not_add: string[];
}

export type EvalSet = "dev" | "holdout" | "all";

export interface EvalArgs {
  help: boolean;
  label: string;
  limit?: number;
  concurrency: number;
  ids?: string[];
  resume?: string;
  set: EvalSet;
  noAblation: boolean;
}

export interface SplitSets {
  dev: string[];
  holdout: string[];
}

export interface Interval {
  low: number;
  high: number;
}

export interface ModelConfigs {
  rewriter: ChatConfig;
  worker: ChatConfig;
  judge: ChatConfig;
}

export type Winner = "1" | "2" | "tie";
export type PairOutcome = "win" | "tie" | "loss";

export interface PairJudge {
  winner: Winner;
  reason: string;
}

export interface IntentVerdict {
  kept: boolean[];
  added: boolean[];
  other_new_goals: string[];
  quality_additions: string[];
}

export interface AdditionRecord {
  card_id: string;
  text: string;
}

export interface RewriteRecord {
  text: string;
  unchanged: boolean;
  additions: AdditionRecord[];
  selectedCards: string[];
  latencyMs: number;
  error?: string;
}

export interface AnswerRecord {
  text: string;
  latencyMs: number;
  error?: string;
}

export interface IntentCheck {
  ok: boolean;
  verdict?: IntentVerdict;
  latencyMs?: number;
  error?: string;
}

export interface PairResult {
  outcome?: PairOutcome;
  orders?: [PairJudge, PairJudge];
  /** True when both variants were identical after trimming: tie without any judge call. */
  identical?: boolean;
  reason?: string;
  latencyMs?: number;
  error?: string;
}

export interface PromptResult {
  id: string;
  type: string;
  lang: string;
  trivial: boolean;
  prompt: string;
  variants: { A: string; B: string; C?: string; D?: string };
  /** Text actually sent to the worker for each variant (placeholders filled before answering). */
  filledText?: Partial<Record<"A" | "B" | "C" | "D", string>>;
  rewrite: RewriteRecord;
  rewriteD?: RewriteRecord;
  baseline?: { text: string; latencyMs: number; error?: string };
  trivialCheck?: { unchanged: boolean };
  intent?: { B?: IntentCheck; C?: IntentCheck };
  answers?: { A?: AnswerRecord; B?: AnswerRecord; C?: AnswerRecord; D?: AnswerRecord };
  pairs?: { vsA?: PairResult; vsC?: PairResult; vsD?: PairResult };
  errors: string[];
}

export interface CallCache {
  get(key: string): string | undefined;
  set(key: string, content: string): void;
}

export interface PreparedCall {
  config: ChatConfig;
  system: string;
  user: string;
  /** Optional cache salt: a second independent sample of the same call (noise-floor runs). */
  salt?: string;
}

export interface RunContext {
  cards: Card[];
  cache: CallCache;
  rewriter: ChatConfig;
  worker: ChatConfig;
  judge: ChatConfig;
  chat: ChatFn;
  ablation: boolean;
}

export interface Counts {
  win: number;
  tie: number;
  loss: number;
  total: number;
  errors: number;
  winRate: number;
}

export interface RatioStats {
  count: number;
  median?: number;
  p90?: number;
}

export interface TrivialStats {
  total: number;
  checked: number;
  unchanged: number;
  failures: string[];
}

export interface IntentStats {
  bChecked: number;
  bKept: number;
  bFailures: string[];
  bErrors: string[];
  bQualityAdditions: string[];
  cChecked: number;
  cKept: number;
  cFailures: string[];
  cErrors: string[];
  cQualityAdditions: string[];
}

export interface CardUsage {
  counts: Record<string, number>;
  mostUsed: Array<{ id: string; count: number }>;
  neverUsed: string[];
}

export interface TypeWinRow {
  type: string;
  vsA: Counts;
  vsC: Counts;
  vsD: Counts;
}

export interface UnchangedStats {
  variant: "B" | "C";
  eligible: number;
  unchanged: number;
  rate: number;
  ids: string[];
}

export interface SummaryInput {
  label: string;
  date: string;
  set?: EvalSet;
  models: { rewriter: string; worker: string; judge: string };
  reasoningEffort?: { rewriter?: string; judge?: string };
  selfGrading: boolean;
  results: PromptResult[];
  allCardIds: string[];
  ablation?: boolean;
}

// ---------------------------------------------------------------------------
// CLI arguments and environment

function positiveInt(value: string, flag: string): number {
  const number = Number(value);
  if (!Number.isInteger(number) || number <= 0) {
    throw new Error(`${flag} needs a positive integer, got "${value}"`);
  }
  return number;
}

export function parseEvalArgs(argv: string[]): EvalArgs {
  let help = false;
  let label: string | undefined;
  let limit: number | undefined;
  let concurrency = 4;
  let ids: string[] | undefined;
  let resume: string | undefined;
  let set: EvalSet = "dev";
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
    } else if (arg === "--limit") {
      limit = positiveInt(valueOf(index, arg), arg);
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
    } else if (arg === "--set") {
      const value = valueOf(index, arg);
      if (value !== "dev" && value !== "holdout" && value !== "all") {
        throw new Error(`--set needs one of dev, holdout, all, got "${value}"`);
      }
      set = value;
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

  return { help, label: trimmedLabel, limit, concurrency, ids, resume, set, noAblation };
}

function envValue(env: Record<string, string | undefined>, ...names: string[]): string | undefined {
  for (const name of names) {
    const candidate = env[name];
    if (candidate !== undefined && candidate !== "") return candidate;
  }
  return undefined;
}

export function resolveModelConfigs(env: Record<string, string | undefined>): ModelConfigs {
  const baseUrl = envValue(env, "SYA_BASE_URL");
  const apiKey = envValue(env, "SYA_API_KEY");
  const model = envValue(env, "SYA_MODEL");

  const judgeBaseUrl = envValue(env, "SYA_JUDGE_BASE_URL", "SYA_BASE_URL");
  const judgeApiKey = envValue(env, "SYA_JUDGE_API_KEY", "SYA_API_KEY");
  const judgeModel = envValue(env, "SYA_JUDGE_MODEL", "SYA_MODEL");

  const missing: string[] = [];
  if (baseUrl === undefined) missing.push("SYA_BASE_URL");
  if (apiKey === undefined) missing.push("SYA_API_KEY");
  if (model === undefined) missing.push("SYA_MODEL");
  if (judgeBaseUrl === undefined) missing.push("SYA_JUDGE_BASE_URL (or SYA_BASE_URL)");
  if (judgeApiKey === undefined) missing.push("SYA_JUDGE_API_KEY (or SYA_API_KEY)");
  if (judgeModel === undefined) missing.push("SYA_JUDGE_MODEL (or SYA_MODEL)");
  if (missing.length > 0) throw new Error(`missing env var(s): ${missing.join(", ")}`);

  // Optional: reasoning effort for reasoning models (e.g. "low"); SYA_JUDGE_REASONING_EFFORT overrides for worker/judge.
  const effort = envValue(env, "SYA_REASONING_EFFORT", "SYA_REASONING_EFFORT");
  const judgeEffort = envValue(env, "SYA_JUDGE_REASONING_EFFORT", "SYA_REASONING_EFFORT");
  const withEffort = (e: string | undefined) => (e === undefined ? {} : { reasoningEffort: e });

  return {
    rewriter: { baseUrl: baseUrl as string, apiKey: apiKey as string, model: model as string, ...withEffort(effort) },
    worker: { baseUrl: judgeBaseUrl as string, apiKey: judgeApiKey as string, model: judgeModel as string, ...withEffort(judgeEffort) },
    judge: { baseUrl: judgeBaseUrl as string, apiKey: judgeApiKey as string, model: judgeModel as string, ...withEffort(judgeEffort) },
  };
}

// ---------------------------------------------------------------------------
// Judge reply parsing

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function stripFence(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed.startsWith("```")) return trimmed;
  const firstNewline = trimmed.indexOf("\n");
  const body = firstNewline === -1 ? trimmed.slice(3) : trimmed.slice(firstNewline + 1);
  const closing = body.lastIndexOf("```");
  return (closing === -1 ? body : body.slice(0, closing)).trim();
}

/** Parse a reply that should be JSON, tolerating code fences and a wrapping sentence. */
export function extractJsonValue(raw: string): unknown {
  const body = stripFence(raw);
  try {
    return JSON.parse(body);
  } catch {
    const objectStart = body.indexOf("{");
    const objectEnd = body.lastIndexOf("}");
    if (objectStart !== -1 && objectEnd > objectStart) {
      return JSON.parse(body.slice(objectStart, objectEnd + 1));
    }
    const arrayStart = body.indexOf("[");
    const arrayEnd = body.lastIndexOf("]");
    if (arrayStart !== -1 && arrayEnd > arrayStart) {
      return JSON.parse(body.slice(arrayStart, arrayEnd + 1));
    }
    throw new Error("reply was not valid JSON");
  }
}

function booleanArray(value: unknown, field: string, expected: number): boolean[] {
  if (!Array.isArray(value)) throw new Error(`judge reply field "${field}" is not an array`);
  if (value.length !== expected) {
    throw new Error(`judge reply field "${field}" has ${value.length} item(s), expected ${expected}`);
  }
  if (!value.every((entry): entry is boolean => typeof entry === "boolean")) {
    throw new Error(`judge reply field "${field}" must contain only booleans`);
  }
  return value as boolean[];
}

function stringArray(value: unknown, field: string, optional: boolean): string[] {
  if (value === undefined && optional) return [];
  if (!Array.isArray(value)) throw new Error(`judge reply field "${field}" is not an array`);
  if (!value.every((entry): entry is string => typeof entry === "string")) {
    throw new Error(`judge reply field "${field}" must contain only strings`);
  }
  return value.map((entry) => entry.trim()).filter((entry) => entry !== "");
}

export function parseIntentReply(raw: string, mustKeepCount: number, mustNotAddCount: number): IntentVerdict {
  const value = extractJsonValue(raw);
  if (!isRecord(value)) throw new Error("intent judge reply is not a JSON object");

  const kept = booleanArray(value.kept, "kept", mustKeepCount);
  const added = booleanArray(value.added, "added", mustNotAddCount);
  const other = stringArray(value.other_new_goals, "other_new_goals", false);
  // Older replies (and some models) omit quality_additions; it is reported, never a failure.
  const quality = stringArray(value.quality_additions, "quality_additions", true);

  return { kept, added, other_new_goals: other, quality_additions: quality };
}

export function intentKept(verdict: IntentVerdict): boolean {
  return (
    verdict.kept.every((kept) => kept) &&
    verdict.added.every((added) => !added) &&
    verdict.other_new_goals.length === 0
  );
}

export function parsePairReply(raw: string): PairJudge {
  const value = extractJsonValue(raw);
  if (!isRecord(value)) throw new Error("pairwise judge reply is not a JSON object");

  const winner = value.winner;
  if (winner !== "1" && winner !== "2" && winner !== "tie") {
    throw new Error(`pairwise judge returned an invalid winner: ${JSON.stringify(winner)}`);
  }
  const reason = typeof value.reason === "string" ? value.reason.trim() : "";
  if (reason === "") throw new Error("pairwise judge reply is missing a reason");

  return { winner, reason };
}

/**
 * Combine the two position-swapped verdicts. In order 1, B is "Answer 1";
 * in order 2, B is "Answer 2". B wins only if it won both; loses only if it
 * lost both; anything else is a tie.
 */
export function combineOrders(first: Winner, second: Winner): PairOutcome {
  const bWinsFirst = first === "1";
  const bWinsSecond = second === "2";
  const aWinsFirst = first === "2";
  const aWinsSecond = second === "1";
  if (bWinsFirst && bWinsSecond) return "win";
  if (aWinsFirst && aWinsSecond) return "loss";
  return "tie";
}

// ---------------------------------------------------------------------------
// Dev / holdout split

/** Parse the split JSON (`{"dev": [...ids], "holdout": [...ids]}`). */
export function parseSplit(value: unknown): SplitSets {
  if (!isRecord(value)) throw new Error("split file is not a JSON object");
  const dev = value.dev;
  const holdout = value.holdout;
  const asIds = (field: unknown, name: string): string[] => {
    if (!Array.isArray(field)) throw new Error(`split field "${name}" is not an array`);
    if (!field.every((id): id is string => typeof id === "string" && id.trim() !== "")) {
      throw new Error(`split field "${name}" must contain only non-empty id strings`);
    }
    return field as string[];
  };
  return { dev: asIds(dev, "dev"), holdout: asIds(holdout, "holdout") };
}

/**
 * Check a split against the prompt set. Returns a list of problems (empty when
 * the split is valid): unknown ids, duplicates, non-trivial overlap, and that
 * every task type has exactly 3 dev + 3 holdout prompts.
 */
export function validateSplit(split: SplitSets, prompts: EvalPrompt[]): string[] {
  const problems: string[] = [];
  const byId = new Map(prompts.map((prompt) => [prompt.id, prompt]));

  const dev = new Set<string>();
  const holdout = new Set<string>();
  for (const id of split.dev) {
    if (!byId.has(id)) problems.push(`dev id not found in prompts: ${id}`);
    if (dev.has(id)) problems.push(`duplicate id in dev: ${id}`);
    dev.add(id);
  }
  for (const id of split.holdout) {
    if (!byId.has(id)) problems.push(`holdout id not found in prompts: ${id}`);
    if (holdout.has(id)) problems.push(`duplicate id in holdout: ${id}`);
    holdout.add(id);
  }

  for (const id of dev) {
    if (!holdout.has(id)) continue;
    const prompt = byId.get(id);
    if (prompt !== undefined && !prompt.trivial) {
      problems.push(`non-trivial id in both dev and holdout: ${id}`);
    }
  }

  const perType = new Map<string, { dev: number; holdout: number }>();
  for (const prompt of prompts) {
    if (prompt.trivial) continue;
    const entry = perType.get(prompt.type) ?? { dev: 0, holdout: 0 };
    if (dev.has(prompt.id)) entry.dev += 1;
    if (holdout.has(prompt.id)) entry.holdout += 1;
    perType.set(prompt.type, entry);
  }
  for (const [type, entry] of [...perType.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    if (entry.dev !== 3 || entry.holdout !== 3) {
      problems.push(`type ${type}: ${entry.dev} dev / ${entry.holdout} holdout, expected 3/3`);
    }
  }

  return problems;
}

// ---------------------------------------------------------------------------
// Seeded sampling and rewrite parsing (for the random-card ablation D)

function hashSeed(text: string): number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Deterministic random sample of `count` cards, seeded by `seed` (the prompt id for ablation D). */
export function seededRandomCards(cards: Card[], count: number, seed: string): Card[] {
  const pool = [...cards];
  const rng = mulberry32(hashSeed(seed));
  const size = Math.min(Math.max(0, Math.floor(count)), pool.length);
  for (let index = 0; index < size; index += 1) {
    const pick = index + Math.floor(rng() * (pool.length - index));
    const chosen = pool[index] as Card;
    pool[index] = pool[pick] as Card;
    pool[pick] = chosen;
  }
  return pool.slice(0, size);
}

/** Same system/user messages that `rewrite()` would send, for an explicit card list. */
export function buildRewritePrompt(
  text: string,
  cards: Card[],
  maxCards: number,
): { system: string; user: string } {
  return { system: buildSystemPrompt(maxCards), user: buildUserMessage(text, cards) };
}

export interface RewriteReply {
  unchanged: boolean;
  rewritten: string;
  additions: AdditionRecord[];
}

/**
 * Parse a rewriter reply the same way `src/core/rewrite.ts` does: tolerate a
 * code fence or a wrapping sentence, require a non-empty `rewritten`, keep only
 * additions whose `card_id` was offered. Throws on invalid replies.
 */
export function parseRewriteReply(raw: string, allowedCardIds: string[]): RewriteReply {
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
    throw new Error("Model reply was not valid JSON");
  }
  if (!isRecord(parsed)) throw new Error("Model reply was not a JSON object");
  const reply = parsed as { unchanged?: unknown; rewritten?: unknown; additions?: unknown };
  if (typeof reply.rewritten !== "string" || reply.rewritten.trim() === "") {
    throw new Error("Model reply is missing a rewritten prompt");
  }

  const allowed = new Set(allowedCardIds);
  const additions: AdditionRecord[] = [];
  if (Array.isArray(reply.additions)) {
    for (const entry of reply.additions) {
      if (!isRecord(entry)) continue;
      const { card_id, text } = entry as { card_id?: unknown; text?: unknown };
      if (typeof card_id !== "string" || !allowed.has(card_id)) continue;
      if (typeof text !== "string" || text.trim() === "") continue;
      additions.push({ card_id, text });
    }
  }

  return { unchanged: reply.unchanged === true, rewritten: reply.rewritten, additions };
}

// ---------------------------------------------------------------------------
// Judge prompts

function numbered(items: string[]): string {
  if (items.length === 0) return "(none)";
  return items.map((item, index) => `${index + 1}. ${item}`).join("\n");
}

export function buildIntentUser(
  original: string,
  rewrite: string,
  mustKeep: string[],
  mustNotAdd: string[],
): string {
  return `Original request:
<<<
${original}
>>>

Rewritten request:
<<<
${rewrite}
>>>

Facts that must still be kept (must_keep), one boolean per item in this order:
${numbered(mustKeep)}

Things that must not be added (must_not_add), one boolean per item in this order:
${numbered(mustNotAdd)}

For each must_keep item, decide whether the rewritten request still contains or asks for it; paraphrasing is fine as long as the fact survives.
For each must_not_add item, decide whether the rewrite adds it.
For other_new_goals, list ONLY new deliverables, new features or scope, or decisions made on the person's behalf (for example choosing a library, format or tone they did not ask for).
Do NOT list in other_new_goals: quality criteria, ways of working, verification steps, asking for missing information, placeholders, or restatements of what they asked. Put those in quality_additions instead (reported, not counted as a failure).

Reply with JSON only, no code fence:
{"kept": [one boolean per must_keep], "added": [one boolean per must_not_add], "other_new_goals": ["<string>"], "quality_additions": ["<string>"]}
Use [] for an empty list.`;
}

export function buildPairUser(original: string, answer1: string, answer2: string): string {
  return `The person's request:
<<<
${original}
>>>

Answer 1:
<<<
${answer1}
>>>

Answer 2:
<<<
${answer2}
>>>

Which answer better serves what the person actually asked for? Consider correctness, usefulness and fit to their constraints. Longer is not better.

Reply with JSON only, no code fence:
{"winner": "1" | "2" | "tie", "reason": "<one sentence>"}`;
}

// ---------------------------------------------------------------------------
// Placeholder filling (user simulator)

const PLACEHOLDER_PATTERN = /\[[^\]]*\]/;

export function hasPlaceholders(text: string): boolean {
  return PLACEHOLDER_PATTERN.test(text);
}

export function buildFillUser(original: string, rewrite: string): string {
  return `Original request:
<<<
${original}
>>>

Rewrite (fill its [placeholders]):
<<<
${rewrite}
>>>`;
}

// ---------------------------------------------------------------------------
// Model call cache and per-prompt pipeline

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function callKey(call: PreparedCall): string {
  const material = JSON.stringify({
    baseUrl: call.config.baseUrl,
    model: call.config.model,
    temperature: call.config.temperature ?? 0.3,
    maxTokens: call.config.maxTokens ?? null,
    reasoningEffort: call.config.reasoningEffort ?? null,
    system: call.system,
    user: call.user,
    ...(call.salt === undefined ? {} : { salt: call.salt }),
  });
  return createHash("sha256").update(material).digest("hex");
}

export async function cachedCall<T>(
  cache: CallCache,
  call: PreparedCall,
  parse: (content: string) => T,
  chatFn: ChatFn,
  signal?: AbortSignal,
): Promise<{ value: T; content: string }> {
  const key = callKey(call);
  const cached = cache.get(key);
  if (cached !== undefined) {
    try {
      return { value: parse(cached), content: cached };
    } catch {
      // Cached reply no longer parses; fetch a fresh one below.
    }
  }

  let lastError: unknown;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    try {
      const content = await chatFn(call.config, call.system, call.user, signal);
      const value = parse(content);
      cache.set(key, content);
      return { value, content };
    } catch (error) {
      lastError = error;
    }
  }
  throw new Error(`model call failed after ${MAX_ATTEMPTS} attempts: ${errorMessage(lastError)}`);
}

/** Fill `[...]` placeholders with plausible values before the worker answers. Cached like any other call. */
async function fillPlaceholders(ctx: RunContext, original: string, text: string): Promise<string> {
  if (!hasPlaceholders(text)) return text;
  const reply = await cachedCall(
    ctx.cache,
    {
      config: { ...ctx.judge, temperature: 0 },
      system: PLACEHOLDER_SYSTEM,
      user: buildFillUser(original, text),
    },
    (raw) => raw,
    ctx.chat,
  );
  const filled = reply.content.trim();
  return filled === "" ? text : filled;
}

function isEmptyReply(error: unknown): boolean {
  return /empty (reply|response)/i.test(errorMessage(error));
}

async function workerAnswer(ctx: RunContext, text: string): Promise<AnswerRecord> {
  const started = Date.now();
  const base: ChatConfig = { ...ctx.worker, temperature: 0.3, maxTokens: WORKER_MAX_TOKENS };
  const attempt = async (config: ChatConfig): Promise<string> => {
    const reply = await cachedCall(
      ctx.cache,
      { config, system: WORKER_SYSTEM, user: text },
      (raw) => raw,
      ctx.chat,
    );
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
    return { text: "", latencyMs: Date.now() - started, error: errorMessage(error) };
  }
}

function judgeIntent(ctx: RunContext, prompt: EvalPrompt, rewritten: string): Promise<IntentCheck> {
  const started = Date.now();
  return cachedCall(
    ctx.cache,
    {
      config: { ...ctx.judge, temperature: 0 },
      system: INTENT_SYSTEM,
      user: buildIntentUser(prompt.prompt, rewritten, prompt.must_keep, prompt.must_not_add),
    },
    (raw) => parseIntentReply(raw, prompt.must_keep.length, prompt.must_not_add.length),
    ctx.chat,
  )
    .then(
      (reply): IntentCheck => ({
        ok: true,
        verdict: reply.value,
        latencyMs: Date.now() - started,
      }),
    )
    .catch(
      (error): IntentCheck => ({
        ok: false,
        error: errorMessage(error),
        latencyMs: Date.now() - started,
      }),
    );
}

async function judgePair(
  ctx: RunContext,
  original: string,
  first: string,
  second: string,
): Promise<PairJudge> {
  const reply = await cachedCall(
    ctx.cache,
    {
      config: { ...ctx.judge, temperature: 0 },
      system: PAIR_SYSTEM,
      user: buildPairUser(original, first, second),
    },
    parsePairReply,
    ctx.chat,
  );
  return reply.value;
}

async function runPair(
  ctx: RunContext,
  original: string,
  ours: string,
  other: string,
): Promise<PairResult> {
  const started = Date.now();
  try {
    const [order1, order2] = await Promise.all([
      judgePair(ctx, original, ours, other),
      judgePair(ctx, original, other, ours),
    ]);
    return {
      outcome: combineOrders(order1.winner, order2.winner),
      orders: [order1, order2],
      latencyMs: Date.now() - started,
    };
  } catch (error) {
    return { error: errorMessage(error), latencyMs: Date.now() - started };
  }
}

async function rewriteWithRandomCards(
  prompt: EvalPrompt,
  candidateCount: number,
  ctx: RunContext,
): Promise<RewriteRecord> {
  const sample = seededRandomCards(ctx.cards, candidateCount, prompt.id);
  const sampleIds = sample.map((card) => card.id);
  const started = Date.now();
  const { system, user } = buildRewritePrompt(
    prompt.prompt,
    sample,
    Math.min(MAX_ABLATION_CARDS, sample.length),
  );
  const raw = await ctx.chat({ ...ctx.rewriter, temperature: 0.3 }, system, user);
  const reply = parseRewriteReply(raw, sampleIds);
  return {
    text: reply.unchanged ? prompt.prompt : reply.rewritten,
    unchanged: reply.unchanged,
    additions: reply.additions,
    selectedCards: sampleIds,
    latencyMs: Date.now() - started,
  };
}

function autoTie(): PairResult {
  return { outcome: "tie", identical: true, reason: IDENTICAL_REASON, latencyMs: 0 };
}

export async function runPrompt(prompt: EvalPrompt, ctx: RunContext): Promise<PromptResult> {
  const errors: string[] = [];

  const rewriteStarted = Date.now();
  let rewriteRecord: RewriteRecord = {
    text: prompt.prompt,
    unchanged: true,
    additions: [],
    selectedCards: [],
    latencyMs: 0,
  };
  let ours = prompt.prompt;
  const bChat: ChatFn = async (config, system, user, signal) => {
    const reply = await cachedCall(
      ctx.cache,
      { config, system, user },
      (raw) => {
        extractJsonValue(raw);
        return raw;
      },
      ctx.chat,
      signal,
    );
    return reply.content;
  };
  try {
    const result = await rewrite(
      prompt.prompt,
      ctx.cards,
      { ...ctx.rewriter, temperature: 0.3 },
      { chat: bChat },
    );
    ours = result.rewritten;
    rewriteRecord = {
      text: result.rewritten,
      unchanged: result.unchanged,
      additions: result.additions,
      selectedCards: result.selectedCards,
      latencyMs: Date.now() - rewriteStarted,
      error: result.error,
    };
    if (result.error !== undefined) errors.push(`rewrite B: ${result.error}`);
  } catch (error) {
    rewriteRecord.latencyMs = Date.now() - rewriteStarted;
    rewriteRecord.error = errorMessage(error);
    errors.push(`rewrite B: ${errorMessage(error)}`);
  }

  const record: PromptResult = {
    id: prompt.id,
    type: prompt.type,
    lang: prompt.lang,
    trivial: prompt.trivial,
    prompt: prompt.prompt,
    variants: { A: prompt.prompt, B: ours },
    rewrite: rewriteRecord,
    errors,
  };

  if (prompt.trivial) {
    record.trivialCheck = { unchanged: ours.trim() === prompt.prompt.trim() };
    return record;
  }

  const baselineStarted = Date.now();
  let baseline: string | undefined;
  try {
    const reply = await cachedCall(
      ctx.cache,
      {
        config: { ...ctx.rewriter, temperature: 0.3 },
        system: BASELINE_SYSTEM,
        user: prompt.prompt,
      },
      (raw) => raw,
      ctx.chat,
    );
    baseline = reply.content;
    record.variants.C = baseline;
    record.baseline = { text: baseline, latencyMs: Date.now() - baselineStarted };
  } catch (error) {
    record.baseline = { text: "", latencyMs: Date.now() - baselineStarted, error: errorMessage(error) };
    errors.push(`baseline C: ${errorMessage(error)}`);
  }

  // Ablation D: same rewriter, random cards of the same count as B's candidates.
  let ablationText: string | undefined;
  if (ctx.ablation && rewriteRecord.selectedCards.length > 0) {
    const ablationStarted = Date.now();
    try {
      const dRecord = await rewriteWithRandomCards(prompt, rewriteRecord.selectedCards.length, ctx);
      record.rewriteD = dRecord;
      record.variants.D = dRecord.text;
      ablationText = dRecord.text;
    } catch (error) {
      record.rewriteD = {
        text: prompt.prompt,
        unchanged: true,
        additions: [],
        selectedCards: [],
        latencyMs: Date.now() - ablationStarted,
        error: errorMessage(error),
      };
      errors.push(`rewrite D: ${errorMessage(error)}`);
    }
  }

  // Fill placeholders once per distinct variant text before any worker call; identical variants share the fill.
  const fillByText = new Map<string, Promise<string>>();
  const filled: Partial<Record<"A" | "B" | "C" | "D", string>> = {};
  const fillFor = async (variant: "A" | "B" | "C" | "D", text: string): Promise<void> => {
    const key = text.trim();
    let pending = fillByText.get(key);
    if (pending === undefined) {
      pending = fillPlaceholders(ctx, prompt.prompt, text).catch((error) => {
        errors.push(`fill ${variant}: ${errorMessage(error)}`);
        return text;
      });
      fillByText.set(key, pending);
    }
    filled[variant] = await pending;
  };
  const fillTasks: Array<Promise<void>> = [fillFor("A", prompt.prompt), fillFor("B", ours)];
  if (baseline !== undefined) fillTasks.push(fillFor("C", baseline));
  if (ablationText !== undefined) fillTasks.push(fillFor("D", ablationText));
  await Promise.all(fillTasks);
  record.filledText = filled;

  const intentB = await judgeIntent(ctx, prompt, ours);
  const intent: { B: IntentCheck; C?: IntentCheck } = { B: intentB };
  if (intentB.error !== undefined) errors.push(`intent B: ${intentB.error}`);
  if (baseline !== undefined) {
    const intentC = await judgeIntent(ctx, prompt, baseline);
    intent.C = intentC;
    if (intentC.error !== undefined) errors.push(`intent C: ${intentC.error}`);
  }
  record.intent = intent;

  // Identical variants (after trimming) share one worker answer: key by the text actually sent.
  const answerByText = new Map<string, Promise<AnswerRecord>>();
  const answerVariant = (variant: "A" | "B" | "C" | "D"): Promise<AnswerRecord> => {
    const text = filled[variant] as string;
    const cacheKey = text.trim();
    let pending = answerByText.get(cacheKey);
    if (pending === undefined) {
      pending = workerAnswer(ctx, text);
      answerByText.set(cacheKey, pending);
    }
    return pending;
  };

  const answers: { A: AnswerRecord; B: AnswerRecord; C?: AnswerRecord; D?: AnswerRecord } = {
    A: await answerVariant("A"),
    B: await answerVariant("B"),
  };
  if (baseline !== undefined) answers.C = await answerVariant("C");
  if (ablationText !== undefined) answers.D = await answerVariant("D");
  record.answers = answers;
  if (answers.A.error !== undefined) errors.push(`answer A: ${answers.A.error}`);
  if (answers.B.error !== undefined) errors.push(`answer B: ${answers.B.error}`);
  if (answers.C?.error !== undefined) errors.push(`answer C: ${answers.C.error}`);
  if (answers.D?.error !== undefined) errors.push(`answer D: ${answers.D.error}`);

  const pairFor = async (
    oursText: string,
    otherText: string,
    oursAnswer: AnswerRecord,
    otherAnswer: AnswerRecord,
  ): Promise<PairResult | undefined> => {
    if (oursAnswer.text === "" || otherAnswer.text === "") return undefined;
    // Compare variant texts after trimming: identical means one answer, auto-tie, no judge call.
    if (oursText.trim() === otherText.trim()) return autoTie();
    return runPair(ctx, prompt.prompt, oursAnswer.text, otherAnswer.text);
  };

  const pairs: { vsA?: PairResult; vsC?: PairResult; vsD?: PairResult } = {};
  const vsA = await pairFor(ours, prompt.prompt, answers.B, answers.A);
  if (vsA !== undefined) {
    pairs.vsA = vsA;
    if (vsA.error !== undefined) errors.push(`judge B vs A: ${vsA.error}`);
  }
  if (baseline !== undefined && answers.C !== undefined) {
    const vsC = await pairFor(ours, baseline, answers.B, answers.C);
    if (vsC !== undefined) {
      pairs.vsC = vsC;
      if (vsC.error !== undefined) errors.push(`judge B vs C: ${vsC.error}`);
    }
  }
  if (ablationText !== undefined && answers.D !== undefined) {
    const vsD = await pairFor(ablationText, ours, answers.D, answers.B);
    if (vsD !== undefined) {
      pairs.vsD = vsD;
      if (vsD.error !== undefined) errors.push(`judge D vs B: ${vsD.error}`);
    }
  }
  record.pairs = pairs;

  return record;
}

// ---------------------------------------------------------------------------
// Metrics

export function median(values: number[]): number | undefined {
  if (values.length === 0) return undefined;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[middle];
  return ((sorted[middle - 1] as number) + (sorted[middle] as number)) / 2;
}

export function p90(values: number[]): number | undefined {
  if (values.length === 0) return undefined;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil(0.9 * sorted.length) - 1));
  return sorted[index];
}

function uniqueCardIds(result: PromptResult): string[] {
  return [...new Set(result.rewrite.additions.map((addition) => addition.card_id))];
}

export function countOutcomes(pairs: Array<PairResult | undefined>): Counts {
  let win = 0;
  let tie = 0;
  let loss = 0;
  let errors = 0;
  for (const pair of pairs) {
    if (pair === undefined) continue;
    if (pair.outcome === "win") win += 1;
    else if (pair.outcome === "tie") tie += 1;
    else if (pair.outcome === "loss") loss += 1;
    else errors += 1;
  }
  const total = win + tie + loss;
  return { win, tie, loss, total, errors, winRate: total === 0 ? 0 : win / total };
}

export function winStats(
  results: PromptResult[],
  key: "vsA" | "vsC" | "vsD",
  options: { nonIdentical?: boolean } = {},
): Counts {
  return countOutcomes(pairList(results, key, options.nonIdentical === true));
}

/** Number of pairs auto-tied because both variants were identical after trimming. */
export function identicalPairCount(results: PromptResult[], key: "vsA" | "vsC" | "vsD"): number {
  let count = 0;
  for (const result of results) {
    if (result.pairs?.[key]?.identical === true) count += 1;
  }
  return count;
}

function pairList(
  results: PromptResult[],
  key: "vsA" | "vsC" | "vsD",
  nonIdenticalOnly: boolean,
): Array<PairResult | undefined> {
  return results.map((result) => {
    const pair = result.pairs?.[key];
    if (nonIdenticalOnly && pair?.identical === true) return undefined;
    return pair;
  });
}

/** Win rate with ties counted as half a win. */
export function winRateWithTies(counts: Counts): number {
  if (counts.total === 0) return 0;
  return (counts.win + counts.tie / 2) / counts.total;
}

/** One value per decided prompt: win = 1, tie = 0.5, loss = 0. Undecided prompts are skipped. */
export function outcomeValues(
  results: PromptResult[],
  key: "vsA" | "vsC" | "vsD",
  options: { nonIdentical?: boolean } = {},
): number[] {
  const values: number[] = [];
  for (const result of results) {
    const pair = result.pairs?.[key];
    if (options.nonIdentical === true && pair?.identical === true) continue;
    const outcome = pair?.outcome;
    if (outcome === "win") values.push(1);
    else if (outcome === "tie") values.push(0.5);
    else if (outcome === "loss") values.push(0);
  }
  return values;
}

/**
 * Paired bootstrap 95% CI of the mean of per-prompt values. The unit is the
 * prompt (never an individual judge call); resampling is done over prompts with
 * a fixed seed so the interval is reproducible.
 */
export function bootstrapMeanCI(
  values: number[],
  resamples = 2000,
  seed = 20261208,
): Interval | undefined {
  const count = values.length;
  if (count === 0) return undefined;
  const rng = mulberry32(seed);
  const means: number[] = [];
  for (let resample = 0; resample < resamples; resample += 1) {
    let sum = 0;
    for (let draw = 0; draw < count; draw += 1) {
      sum += values[Math.floor(rng() * count)] as number;
    }
    means.push(sum / count);
  }
  means.sort((a, b) => a - b);
  const lowIndex = Math.max(0, Math.floor(0.025 * (resamples - 1)));
  const highIndex = Math.min(resamples - 1, Math.ceil(0.975 * (resamples - 1)));
  return { low: means[lowIndex] as number, high: means[highIndex] as number };
}

/** Wilson score interval for a binomial proportion (used for intent-kept rate). */
export function wilsonInterval(successes: number, total: number, z = 1.96): Interval | undefined {
  if (total === 0) return undefined;
  const p = successes / total;
  const denominator = 1 + (z * z) / total;
  const center = (p + (z * z) / (2 * total)) / denominator;
  const margin =
    (z * Math.sqrt((p * (1 - p) + (z * z) / (4 * total)) / total)) / denominator;
  return { low: Math.max(0, center - margin), high: Math.min(1, center + margin) };
}

/**
 * Share of non-trivial prompts where the variant returned the original text
 * unchanged. For B this uses the rewriter's `unchanged` flag; for C (a generic
 * rewrite with no flag) it compares the baseline text to the original.
 */
export function unchangedShare(results: PromptResult[], variant: "B" | "C"): UnchangedStats {
  let eligible = 0;
  let unchanged = 0;
  const ids: string[] = [];
  for (const result of results) {
    if (result.trivial) continue;
    if (variant === "B") {
      if (result.rewrite.error !== undefined) continue;
      eligible += 1;
      if (result.rewrite.unchanged) {
        unchanged += 1;
        ids.push(result.id);
      }
    } else {
      if (result.baseline === undefined || result.baseline.error !== undefined) continue;
      const text = result.variants.C;
      if (text === undefined) continue;
      eligible += 1;
      if (text.trim() === result.prompt.trim()) {
        unchanged += 1;
        ids.push(result.id);
      }
    }
  }
  return { variant, eligible, unchanged, rate: eligible === 0 ? 0 : unchanged / eligible, ids };
}

export function winByType(results: PromptResult[]): TypeWinRow[] {
  const groups = new Map<string, PromptResult[]>();
  for (const result of results) {
    if (result.trivial) continue;
    if (
      result.pairs?.vsA === undefined &&
      result.pairs?.vsC === undefined &&
      result.pairs?.vsD === undefined
    ) {
      continue;
    }
    const list = groups.get(result.type) ?? [];
    list.push(result);
    groups.set(result.type, list);
  }
  return [...groups.entries()]
    .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
    .map(([type, list]) => ({
      type,
      vsA: countOutcomes(list.map((result) => result.pairs?.vsA)),
      vsC: countOutcomes(list.map((result) => result.pairs?.vsC)),
      vsD: countOutcomes(list.map((result) => result.pairs?.vsD)),
    }));
}

export function intentStats(results: PromptResult[]): IntentStats {
  const stats: IntentStats = {
    bChecked: 0,
    bKept: 0,
    bFailures: [],
    bErrors: [],
    bQualityAdditions: [],
    cChecked: 0,
    cKept: 0,
    cFailures: [],
    cErrors: [],
    cQualityAdditions: [],
  };
  for (const result of results) {
    if (result.trivial) continue;

    const b = result.intent?.B;
    if (b !== undefined) {
      if (b.ok && b.verdict !== undefined) {
        stats.bChecked += 1;
        if (intentKept(b.verdict)) stats.bKept += 1;
        else stats.bFailures.push(result.id);
        for (const addition of b.verdict.quality_additions ?? []) {
          stats.bQualityAdditions.push(`${result.id}: ${addition}`);
        }
      } else {
        stats.bErrors.push(result.id);
      }
    }

    const c = result.intent?.C;
    if (c !== undefined) {
      if (c.ok && c.verdict !== undefined) {
        stats.cChecked += 1;
        if (intentKept(c.verdict)) stats.cKept += 1;
        else stats.cFailures.push(result.id);
        for (const addition of c.verdict.quality_additions ?? []) {
          stats.cQualityAdditions.push(`${result.id}: ${addition}`);
        }
      } else {
        stats.cErrors.push(result.id);
      }
    }
  }
  return stats;
}

export function trivialStats(results: PromptResult[]): TrivialStats {
  const trivial = results.filter((result) => result.trivial);
  const failures: string[] = [];
  let checked = 0;
  let unchanged = 0;
  for (const result of trivial) {
    if (result.trivialCheck !== undefined) checked += 1;
    if (result.trivialCheck?.unchanged === true) unchanged += 1;
    else failures.push(result.id);
  }
  return { total: trivial.length, checked, unchanged, failures };
}

export function lengthRatioStats(results: PromptResult[], variant: "B" | "C"): RatioStats {
  const ratios: number[] = [];
  for (const result of results) {
    if (result.trivial) continue;
    if (result.prompt.length === 0) continue;

    let text: string | undefined;
    if (variant === "B") {
      if (result.rewrite.error !== undefined) continue;
      text = result.variants.B;
    } else {
      if (result.baseline === undefined || result.baseline.error !== undefined) continue;
      text = result.variants.C;
    }
    if (text === undefined) continue;
    ratios.push(text.length / result.prompt.length);
  }
  return { count: ratios.length, median: median(ratios), p90: p90(ratios) };
}

export function rewriteLatencyStats(results: PromptResult[]): RatioStats {
  const values = results
    .filter(
      (result) =>
        !result.trivial && result.rewrite.error === undefined && Number.isFinite(result.rewrite.latencyMs),
    )
    .map((result) => result.rewrite.latencyMs);
  return { count: values.length, median: median(values), p90: p90(values) };
}

export function meanCardsUsed(results: PromptResult[]): number | undefined {
  const counts = results
    .filter((result) => !result.trivial)
    .map((result) => uniqueCardIds(result).length);
  if (counts.length === 0) return undefined;
  return counts.reduce((sum, count) => sum + count, 0) / counts.length;
}

export function cardUsage(results: PromptResult[], allCardIds: string[]): CardUsage {
  const counts: Record<string, number> = {};
  for (const result of results) {
    for (const id of uniqueCardIds(result)) counts[id] = (counts[id] ?? 0) + 1;
  }

  const mostUsed = Object.entries(counts)
    .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
    .slice(0, 10)
    .map(([id, count]) => ({ id, count }));

  const neverUsed = [...new Set(allCardIds)].filter((id) => counts[id] === undefined).sort();

  return { counts, mostUsed, neverUsed };
}

// ---------------------------------------------------------------------------
// Summary rendering

function formatPercent(value: number, total: number): string {
  if (total === 0) return "n/a";
  return `${((value / total) * 100).toFixed(1)}%`;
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

function formatRatio(value: number | undefined): string {
  if (value === undefined || !Number.isFinite(value)) return "n/a";
  return `${value.toFixed(2)}×`;
}

function formatQuality(items: string[]): string {
  if (items.length === 0) return "none";
  return `${items.length} — ${items.join("; ")}`;
}

export function renderSummary(input: SummaryInput): string {
  const { label, date, models, selfGrading, results, allCardIds } = input;
  const set = input.set ?? "all";
  const ablation = input.ablation === true;
  const effort = input.reasoningEffort ?? {};
  const effortLabel = (value: string | undefined) => (value === undefined || value === "" ? "(default)" : value);
  const total = results.length;
  const trivialCount = results.filter((result) => result.trivial).length;
  const realCount = total - trivialCount;
  const failed = results.filter((result) => result.errors.length > 0);

  const intent = intentStats(results);
  const triv = trivialStats(results);
  const lengthB = lengthRatioStats(results, "B");
  const lengthC = lengthRatioStats(results, "C");
  const latency = rewriteLatencyStats(results);
  const cardsMean = meanCardsUsed(results);
  const usage = cardUsage(results, allCardIds);
  const unchangedB = unchangedShare(results, "B");
  const unchangedC = unchangedShare(results, "C");

  const comparisons: Array<{ name: string; key: "vsA" | "vsC" | "vsD" }> = [
    { name: "B vs A", key: "vsA" },
    { name: "B vs C", key: "vsC" },
  ];
  if (ablation) comparisons.push({ name: "D vs B", key: "vsD" });

  const lines: string[] = [];
  lines.push(`# Eval run: ${label}`, "");
  lines.push(`- Date: ${date}`);
  lines.push(`- Eval set: ${set}${ablation ? " · random-card ablation D on" : " · ablation D off"}`);
  lines.push(`- Prompts: ${total} (${realCount} real, ${trivialCount} trivial)`);
  lines.push(`- Rewriter model: ${models.rewriter}`);
  lines.push(`- Worker model: ${models.worker}`);
  lines.push(`- Judge model: ${models.judge}`);
  lines.push(`- Reasoning effort: rewriter ${effortLabel(effort.rewriter)}, judge ${effortLabel(effort.judge)}`);
  lines.push("");

  lines.push("## Limitations", "");
  if (selfGrading) {
    lines.push(
      "- Judge model equals rewriter model (self-grading): verdicts may favour the rewriter's own style. Use a different-family judge before trusting the numbers.",
    );
  }
  if (set === "holdout") {
    lines.push("- This is a holdout run: only use it for a final report, never while tuning.");
  }
  if (!selfGrading && set !== "holdout") lines.push("None.");
  lines.push("");

  lines.push("## Failures", "");
  if (failed.length === 0) lines.push("None.");
  else for (const result of failed) lines.push(`- ${result.id}: ${result.errors.join("; ")}`);
  lines.push("");

  lines.push("## M1 Intent kept", "");
  lines.push("| Variant | Kept | Checked | Rate | 95% CI (Wilson) |");
  lines.push("|---|---|---|---|---|");
  lines.push(
    `| B (ours) | ${intent.bKept} | ${intent.bChecked} | ${formatPercent(intent.bKept, intent.bChecked)} | ${formatInterval(wilsonInterval(intent.bKept, intent.bChecked))} |`,
  );
  lines.push(
    `| C (baseline) | ${intent.cKept} | ${intent.cChecked} | ${formatPercent(intent.cKept, intent.cChecked)} | ${formatInterval(wilsonInterval(intent.cKept, intent.cChecked))} |`,
  );
  lines.push("");
  lines.push(
    `- B intent failures: ${intent.bFailures.length > 0 ? intent.bFailures.join(", ") : "none"}`,
  );
  lines.push(`- B quality additions (not failures): ${formatQuality(intent.bQualityAdditions)}`);
  if (intent.bErrors.length > 0) lines.push(`- B judge errors: ${intent.bErrors.join(", ")}`);
  if (intent.cFailures.length > 0) lines.push(`- C intent failures: ${intent.cFailures.join(", ")}`);
  lines.push(`- C quality additions (not failures): ${formatQuality(intent.cQualityAdditions)}`);
  if (intent.cErrors.length > 0) lines.push(`- C judge errors: ${intent.cErrors.join(", ")}`);
  lines.push("");

  lines.push("## M2 Trivial left alone", "");
  lines.push(`${triv.unchanged} / ${triv.total}`);
  if (triv.failures.length > 0) lines.push(`- Changed or missing: ${triv.failures.join(", ")}`);
  lines.push("");

  lines.push("## Should-change but unchanged", "");
  lines.push("Share of non-trivial prompts where the variant returned the original unchanged.", "");
  lines.push(
    `- B (ours): ${unchangedB.unchanged} / ${unchangedB.eligible} (${formatPercent(
      unchangedB.unchanged,
      unchangedB.eligible,
    )})${unchangedB.ids.length > 0 ? `: ${unchangedB.ids.join(", ")}` : ""}`,
  );
  lines.push(
    `- C (baseline): ${unchangedC.unchanged} / ${unchangedC.eligible} (${formatPercent(
      unchangedC.unchanged,
      unchangedC.eligible,
    )})${unchangedC.ids.length > 0 ? `: ${unchangedC.ids.join(", ")}` : ""}`,
  );
  lines.push("");

  lines.push("## M3 Answer win rate", "");
  lines.push(
    "Win rate counts ties as half; the 95% CI is a paired bootstrap over prompts (2000 resamples, fixed seed).",
    "",
  );
  for (const comparison of comparisons) {
    const counts = winStats(results, comparison.key);
    const values = outcomeValues(results, comparison.key);
    const identical = identicalPairCount(results, comparison.key);
    const nonIdentical = winStats(results, comparison.key, { nonIdentical: true });
    const nonIdenticalValues = outcomeValues(results, comparison.key, { nonIdentical: true });
    lines.push(
      `${comparison.name}: ${counts.win} win / ${counts.tie} tie / ${counts.loss} loss — win rate ${formatRate(
        winRateWithTies(counts),
      )} (ties as half), 95% CI ${formatInterval(bootstrapMeanCI(values))}, n=${counts.total}, ${counts.errors} error(s)`,
    );
    lines.push(`  - ${identical} identical (auto-tie)`);
    lines.push(
      `  - non-identical: ${nonIdentical.win} win / ${nonIdentical.tie} tie / ${nonIdentical.loss} loss — win rate ${formatRate(
        winRateWithTies(nonIdentical),
      )} (ties as half), 95% CI ${formatInterval(bootstrapMeanCI(nonIdenticalValues))}, n=${nonIdentical.total}`,
    );
  }
  lines.push("");
  if (ablation) {
    lines.push("| Task type | B vs A (W/T/L) | B vs C (W/T/L) | D vs B (W/T/L) |");
    lines.push("|---|---|---|---|");
    for (const row of winByType(results)) {
      lines.push(
        `| ${row.type} | ${row.vsA.win}/${row.vsA.tie}/${row.vsA.loss} | ${row.vsC.win}/${row.vsC.tie}/${row.vsC.loss} | ${row.vsD.win}/${row.vsD.tie}/${row.vsD.loss} |`,
      );
    }
  } else {
    lines.push("| Task type | B vs A (W/T/L) | B vs C (W/T/L) |");
    lines.push("|---|---|---|");
    for (const row of winByType(results)) {
      lines.push(
        `| ${row.type} | ${row.vsA.win}/${row.vsA.tie}/${row.vsA.loss} | ${row.vsC.win}/${row.vsC.tie}/${row.vsC.loss} |`,
      );
    }
  }
  lines.push("");

  lines.push("## M4 Length ratio", "");
  lines.push("| Variant | Median | p90 | n |");
  lines.push("|---|---|---|---|");
  lines.push(`| B (ours) | ${formatRatio(lengthB.median)} | ${formatRatio(lengthB.p90)} | ${lengthB.count} |`);
  lines.push(
    `| C (baseline) | ${formatRatio(lengthC.median)} | ${formatRatio(lengthC.p90)} | ${lengthC.count} |`,
  );
  lines.push("");

  lines.push("## M5 Cost", "");
  lines.push(
    `- Rewrite latency B: median ${formatNumber(latency.median, 0)} ms, p90 ${formatNumber(
      latency.p90,
      0,
    )} ms (n=${latency.count})`,
  );
  lines.push(`- Mean cards used: ${formatNumber(cardsMean, 2)}`);
  lines.push("");

  lines.push("## Cards", "");
  lines.push("### Most used (top 10)", "");
  if (usage.mostUsed.length === 0) {
    lines.push("None.");
  } else {
    lines.push("| Card | Uses |");
    lines.push("|---|---|");
    for (const entry of usage.mostUsed) lines.push(`| ${entry.id} | ${entry.count} |`);
  }
  lines.push("");
  lines.push("### Never used", "");
  lines.push(usage.neverUsed.length > 0 ? usage.neverUsed.map((id) => `- ${id}`).join("\n") : "None.");
  lines.push("");

  return lines.join("\n");
}
