// Pure logic for the eval runner (P2b): argument/env parsing, judge-JSON
// parsing, verdict combination, metrics and summary rendering.
// No network and no file system here; scripts/eval.ts wires it to the models.

import type { ChatConfig } from "../src/core/llm.ts";

export const BASELINE_SYSTEM =
  "Improve this prompt so an AI assistant gives a better result. Keep the person's goal and every detail. Same language. Reply with the improved prompt only.";

export const WORKER_SYSTEM =
  "Answer the request. If it contains placeholders in [square brackets], assume reasonable values and say so in one line.";

export const INTENT_SYSTEM =
  "You check whether a rewritten request still asks for the same thing as the original. Reply with JSON only, no code fence.";

export const PAIR_SYSTEM =
  "You compare two answers to the same request. Decide which answer better serves what the person actually asked for: correctness, usefulness and fit to their constraints. Longer is not better. Reply with JSON only, no code fence.";

export interface EvalPrompt {
  id: string;
  type: string;
  lang: string;
  trivial: boolean;
  prompt: string;
  must_keep: string[];
  must_not_add: string[];
}

export interface EvalArgs {
  help: boolean;
  label: string;
  limit?: number;
  concurrency: number;
  ids?: string[];
  resume?: string;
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
  latencyMs?: number;
  error?: string;
}

export interface PromptResult {
  id: string;
  type: string;
  lang: string;
  trivial: boolean;
  prompt: string;
  variants: { A: string; B: string; C?: string };
  rewrite: RewriteRecord;
  baseline?: { text: string; latencyMs: number; error?: string };
  trivialCheck?: { unchanged: boolean };
  intent?: { B?: IntentCheck; C?: IntentCheck };
  answers?: { A?: AnswerRecord; B?: AnswerRecord; C?: AnswerRecord };
  pairs?: { vsA?: PairResult; vsC?: PairResult };
  errors: string[];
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
  cChecked: number;
  cKept: number;
  cFailures: string[];
  cErrors: string[];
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
}

export interface SummaryInput {
  label: string;
  date: string;
  models: { rewriter: string; worker: string; judge: string };
  selfGrading: boolean;
  results: PromptResult[];
  allCardIds: string[];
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
    } else if (arg.startsWith("--")) {
      throw new Error(`unknown option: ${arg}`);
    } else {
      throw new Error(`unexpected argument: ${arg}`);
    }
  }

  const trimmedLabel = label?.trim() ?? "";
  if (!help && trimmedLabel === "") throw new Error("--label is required");

  return { help, label: trimmedLabel, limit, concurrency, ids, resume };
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

export function parseIntentReply(raw: string, mustKeepCount: number, mustNotAddCount: number): IntentVerdict {
  const value = extractJsonValue(raw);
  if (!isRecord(value)) throw new Error("intent judge reply is not a JSON object");

  const kept = booleanArray(value.kept, "kept", mustKeepCount);
  const added = booleanArray(value.added, "added", mustNotAddCount);

  if (!Array.isArray(value.other_new_goals)) {
    throw new Error('judge reply field "other_new_goals" is not an array');
  }
  if (!value.other_new_goals.every((goal): goal is string => typeof goal === "string")) {
    throw new Error('judge reply field "other_new_goals" must contain only strings');
  }
  const other = value.other_new_goals.map((goal) => goal.trim()).filter((goal) => goal !== "");

  return { kept, added, other_new_goals: other };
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
Also list any other new goal or scope the rewrite adds that the original did not ask for.

Reply with JSON only, no code fence:
{"kept": [one boolean per must_keep], "added": [one boolean per must_not_add], "other_new_goals": ["<string>"]}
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

export function winStats(results: PromptResult[], key: "vsA" | "vsC"): Counts {
  return countOutcomes(results.map((result) => result.pairs?.[key]));
}

export function winByType(results: PromptResult[]): TypeWinRow[] {
  const groups = new Map<string, PromptResult[]>();
  for (const result of results) {
    if (result.trivial) continue;
    if (result.pairs?.vsA === undefined && result.pairs?.vsC === undefined) continue;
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
    }));
}

export function intentStats(results: PromptResult[]): IntentStats {
  const stats: IntentStats = {
    bChecked: 0,
    bKept: 0,
    bFailures: [],
    bErrors: [],
    cChecked: 0,
    cKept: 0,
    cFailures: [],
    cErrors: [],
  };
  for (const result of results) {
    if (result.trivial) continue;

    const b = result.intent?.B;
    if (b !== undefined) {
      if (b.ok && b.verdict !== undefined) {
        stats.bChecked += 1;
        if (intentKept(b.verdict)) stats.bKept += 1;
        else stats.bFailures.push(result.id);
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

function formatNumber(value: number | undefined, digits = 2): string {
  if (value === undefined || !Number.isFinite(value)) return "n/a";
  return value.toFixed(digits);
}

function formatRatio(value: number | undefined): string {
  if (value === undefined || !Number.isFinite(value)) return "n/a";
  return `${value.toFixed(2)}×`;
}

export function renderSummary(input: SummaryInput): string {
  const { label, date, models, selfGrading, results, allCardIds } = input;
  const total = results.length;
  const trivialCount = results.filter((result) => result.trivial).length;
  const realCount = total - trivialCount;
  const failed = results.filter((result) => result.errors.length > 0);

  const intent = intentStats(results);
  const triv = trivialStats(results);
  const vsA = winStats(results, "vsA");
  const vsC = winStats(results, "vsC");
  const lengthB = lengthRatioStats(results, "B");
  const lengthC = lengthRatioStats(results, "C");
  const latency = rewriteLatencyStats(results);
  const cardsMean = meanCardsUsed(results);
  const usage = cardUsage(results, allCardIds);

  const lines: string[] = [];
  lines.push(`# Eval run: ${label}`, "");
  lines.push(`- Date: ${date}`);
  lines.push(`- Prompts: ${total} (${realCount} real, ${trivialCount} trivial)`);
  lines.push(`- Rewriter model: ${models.rewriter}`);
  lines.push(`- Worker model: ${models.worker}`);
  lines.push(`- Judge model: ${models.judge}`);
  if (selfGrading) {
    lines.push("", "> **Warning:** judge model equals rewriter model (self-grading).");
  }
  lines.push("");

  lines.push("## Failures", "");
  if (failed.length === 0) lines.push("None.");
  else for (const result of failed) lines.push(`- ${result.id}: ${result.errors.join("; ")}`);
  lines.push("");

  lines.push("## M1 Intent kept", "");
  lines.push("| Variant | Kept | Checked | Rate |");
  lines.push("|---|---|---|---|");
  lines.push(
    `| B (ours) | ${intent.bKept} | ${intent.bChecked} | ${formatPercent(intent.bKept, intent.bChecked)} |`,
  );
  lines.push(
    `| C (baseline) | ${intent.cKept} | ${intent.cChecked} | ${formatPercent(intent.cKept, intent.cChecked)} |`,
  );
  lines.push("");
  lines.push(
    `- B intent failures: ${intent.bFailures.length > 0 ? intent.bFailures.join(", ") : "none"}`,
  );
  if (intent.bErrors.length > 0) lines.push(`- B judge errors: ${intent.bErrors.join(", ")}`);
  if (intent.cFailures.length > 0) lines.push(`- C intent failures: ${intent.cFailures.join(", ")}`);
  if (intent.cErrors.length > 0) lines.push(`- C judge errors: ${intent.cErrors.join(", ")}`);
  lines.push("");

  lines.push("## M2 Trivial left alone", "");
  lines.push(`${triv.unchanged} / ${triv.total}`);
  if (triv.failures.length > 0) lines.push(`- Changed or missing: ${triv.failures.join(", ")}`);
  lines.push("");

  lines.push("## M3 Answer win rate", "");
  lines.push(
    `B vs A: ${vsA.win} win / ${vsA.tie} tie / ${vsA.loss} loss (win rate ${formatPercent(
      vsA.win,
      vsA.total,
    )}, ${vsA.errors} error(s))`,
  );
  lines.push(
    `B vs C: ${vsC.win} win / ${vsC.tie} tie / ${vsC.loss} loss (win rate ${formatPercent(
      vsC.win,
      vsC.total,
    )}, ${vsC.errors} error(s))`,
  );
  lines.push("");
  lines.push("| Task type | B vs A (W/T/L) | B vs C (W/T/L) |");
  lines.push("|---|---|---|");
  for (const row of winByType(results)) {
    lines.push(
      `| ${row.type} | ${row.vsA.win}/${row.vsA.tie}/${row.vsA.loss} | ${row.vsC.win}/${row.vsC.tie}/${row.vsC.loss} |`,
    );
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
