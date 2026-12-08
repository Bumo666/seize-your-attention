// Eval runner (P2b). See docs/eval.md for the design and eval/README.md for usage.
//
// For every prompt: rewrite it with our cards (B), rewrite it with a generic
// baseline (C), check intent preservation for B and C, get answers to A/B/C
// from a worker model, then have a judge compare B against A and against C in
// both orders. Every model call is cached in the run directory so --resume can
// skip finished work.

import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { rewrite } from "../src/core/rewrite.ts";
import { chat } from "../src/core/llm.ts";
import type { ChatConfig, ChatFn } from "../src/core/llm.ts";
import type { Card } from "../src/core/types.ts";
import {
  BASELINE_SYSTEM,
  INTENT_SYSTEM,
  PAIR_SYSTEM,
  WORKER_SYSTEM,
  buildIntentUser,
  buildPairUser,
  buildRewritePrompt,
  combineOrders,
  extractJsonValue,
  parseEvalArgs,
  parseIntentReply,
  parsePairReply,
  parseRewriteReply,
  parseSplit,
  renderSummary,
  resolveModelConfigs,
  seededRandomCards,
  validateSplit,
} from "./eval-lib.ts";
import type {
  AnswerRecord,
  EvalArgs,
  EvalPrompt,
  IntentCheck,
  IntentVerdict,
  PairJudge,
  PairResult,
  PromptResult,
  RewriteRecord,
  SplitSets,
} from "./eval-lib.ts";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..");
const PROMPTS_FILE = join(ROOT, "eval", "prompts.jsonl");
const SPLIT_FILE = join(ROOT, "eval", "split.json");
const CARDS_FILE = join(ROOT, "dist", "cards.json");
const RUNS_DIR = join(ROOT, "eval", "runs");

const MAX_ATTEMPTS = 3;
const MAX_ABLATION_CARDS = 3;

const USAGE = `Usage:
  node scripts/eval.ts --label <name> [options]

Options:
  --label <name>       required; results go to eval/runs/<YYYY-MM-DD>-<name>/
  --set <name>         dev | holdout | all (default dev)
  --no-ablation        skip the random-card ablation D (saves cost)
  --limit <n>          only the first n prompts (smoke runs)
  --concurrency <n>    prompts to run in parallel (default 4)
  --ids <a,b,c>        only these prompt ids
  --resume <run dir>   append to an existing run dir, skipping finished prompts
  -h, --help           show this help

Env (keys are never printed):
  rewriter:     SYA_BASE_URL, SYA_API_KEY, SYA_MODEL, SYA_REASONING_EFFORT
  worker/judge: SYA_JUDGE_BASE_URL, SYA_JUDGE_API_KEY, SYA_JUDGE_MODEL, SYA_JUDGE_REASONING_EFFORT
                (each falls back to the matching SYA_ variable)`;

function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function today(): string {
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function sanitizeLabel(label: string): string {
  const cleaned = label
    .trim()
    .replace(/[\\/:*?"<>|\s]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return cleaned === "" ? "run" : cleaned;
}

// ---------------------------------------------------------------------------
// Model call cache

interface CallCache {
  get(key: string): string | undefined;
  set(key: string, content: string): void;
}

function makeCache(dir: string): CallCache {
  return {
    get(key) {
      const file = join(dir, `${key}.json`);
      if (!existsSync(file)) return undefined;
      try {
        const data = JSON.parse(readFileSync(file, "utf8")) as { content?: unknown };
        return typeof data.content === "string" ? data.content : undefined;
      } catch {
        return undefined;
      }
    },
    set(key, content) {
      writeFileSync(join(dir, `${key}.json`), JSON.stringify({ content }), "utf8");
    },
  };
}

interface PreparedCall {
  config: ChatConfig;
  system: string;
  user: string;
}

function callKey(call: PreparedCall): string {
  const material = JSON.stringify({
    baseUrl: call.config.baseUrl,
    model: call.config.model,
    temperature: call.config.temperature ?? 0.3,
    maxTokens: call.config.maxTokens ?? null,
    reasoningEffort: call.config.reasoningEffort ?? null,
    system: call.system,
    user: call.user,
  });
  return createHash("sha256").update(material).digest("hex");
}

async function cachedCall(
  cache: CallCache,
  call: PreparedCall,
  parse: (content: string) => unknown,
  signal?: AbortSignal,
): Promise<{ value: unknown; content: string }> {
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
      const content = await chat(call.config, call.system, call.user, signal);
      const value = parse(content);
      cache.set(key, content);
      return { value, content };
    } catch (error) {
      lastError = error;
    }
  }
  throw new Error(`model call failed after ${MAX_ATTEMPTS} attempts: ${message(lastError)}`);
}

// ---------------------------------------------------------------------------
// Per-prompt pipeline

interface RunContext {
  cards: Card[];
  cache: CallCache;
  rewriter: ChatConfig;
  worker: ChatConfig;
  judge: ChatConfig;
  bChat: ChatFn;
  ablation: boolean;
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
  )
    .then(
      (reply): IntentCheck => ({
        ok: true,
        verdict: reply.value as IntentVerdict,
        latencyMs: Date.now() - started,
      }),
    )
    .catch(
      (error): IntentCheck => ({
        ok: false,
        error: message(error),
        latencyMs: Date.now() - started,
      }),
    );
}

function answer(ctx: RunContext, text: string): Promise<AnswerRecord> {
  const started = Date.now();
  return cachedCall(
    ctx.cache,
    {
      config: { ...ctx.worker, temperature: 0.3, maxTokens: 1200 },
      system: WORKER_SYSTEM,
      user: text,
    },
    (raw) => raw,
  )
    .then((reply): AnswerRecord => ({ text: reply.content, latencyMs: Date.now() - started }))
    .catch(
      (error): AnswerRecord => ({ text: "", latencyMs: Date.now() - started, error: message(error) }),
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
  );
  return reply.value as PairJudge;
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
    return { error: message(error), latencyMs: Date.now() - started };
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
  const raw = await ctx.bChat({ ...ctx.rewriter, temperature: 0.3 }, system, user);
  const reply = parseRewriteReply(raw, sampleIds);
  return {
    text: reply.unchanged ? prompt.prompt : reply.rewritten,
    unchanged: reply.unchanged,
    additions: reply.additions,
    selectedCards: sampleIds,
    latencyMs: Date.now() - started,
  };
}

async function runPrompt(prompt: EvalPrompt, ctx: RunContext): Promise<PromptResult> {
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
  try {
    const result = await rewrite(
      prompt.prompt,
      ctx.cards,
      { ...ctx.rewriter, temperature: 0.3 },
      { chat: ctx.bChat },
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
    rewriteRecord.error = message(error);
    errors.push(`rewrite B: ${message(error)}`);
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
    );
    baseline = reply.content;
    record.variants.C = baseline;
    record.baseline = { text: baseline, latencyMs: Date.now() - baselineStarted };
  } catch (error) {
    record.baseline = { text: "", latencyMs: Date.now() - baselineStarted, error: message(error) };
    errors.push(`baseline C: ${message(error)}`);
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
        error: message(error),
      };
      errors.push(`rewrite D: ${message(error)}`);
    }
  }

  const intentB = await judgeIntent(ctx, prompt, ours);
  const intent: { B: IntentCheck; C?: IntentCheck } = { B: intentB };
  if (intentB.error !== undefined) errors.push(`intent B: ${intentB.error}`);
  if (baseline !== undefined) {
    const intentC = await judgeIntent(ctx, prompt, baseline);
    intent.C = intentC;
    if (intentC.error !== undefined) errors.push(`intent C: ${intentC.error}`);
  }
  record.intent = intent;

  const [answerA, answerB] = await Promise.all([answer(ctx, prompt.prompt), answer(ctx, ours)]);
  const answerC = baseline !== undefined ? await answer(ctx, baseline) : undefined;
  const answerD = ablationText !== undefined ? await answer(ctx, ablationText) : undefined;
  const answers: { A: AnswerRecord; B: AnswerRecord; C?: AnswerRecord; D?: AnswerRecord } = {
    A: answerA,
    B: answerB,
  };
  if (answerC !== undefined) answers.C = answerC;
  if (answerD !== undefined) answers.D = answerD;
  record.answers = answers;
  if (answerA.error !== undefined) errors.push(`answer A: ${answerA.error}`);
  if (answerB.error !== undefined) errors.push(`answer B: ${answerB.error}`);
  if (answerC?.error !== undefined) errors.push(`answer C: ${answerC.error}`);
  if (answerD?.error !== undefined) errors.push(`answer D: ${answerD.error}`);

  const pairs: { vsA?: PairResult; vsC?: PairResult; vsD?: PairResult } = {};
  if (answerB.text !== "" && answerA.text !== "") {
    const vsA = await runPair(ctx, prompt.prompt, answerB.text, answerA.text);
    pairs.vsA = vsA;
    if (vsA.error !== undefined) errors.push(`judge B vs A: ${vsA.error}`);
  }
  if (answerC !== undefined && answerB.text !== "" && answerC.text !== "") {
    const vsC = await runPair(ctx, prompt.prompt, answerB.text, answerC.text);
    pairs.vsC = vsC;
    if (vsC.error !== undefined) errors.push(`judge B vs C: ${vsC.error}`);
  }
  if (answerD !== undefined && answerB.text !== "" && answerD.text !== "") {
    const vsD = await runPair(ctx, prompt.prompt, answerD.text, answerB.text);
    pairs.vsD = vsD;
    if (vsD.error !== undefined) errors.push(`judge D vs B: ${vsD.error}`);
  }
  record.pairs = pairs;

  return record;
}

function failedResult(prompt: EvalPrompt, error: unknown): PromptResult {
  const detail = message(error);
  return {
    id: prompt.id,
    type: prompt.type,
    lang: prompt.lang,
    trivial: prompt.trivial,
    prompt: prompt.prompt,
    variants: { A: prompt.prompt, B: prompt.prompt },
    rewrite: {
      text: prompt.prompt,
      unchanged: true,
      additions: [],
      selectedCards: [],
      latencyMs: 0,
      error: detail,
    },
    errors: [`runner: ${detail}`],
  };
}

// ---------------------------------------------------------------------------
// Files

function loadPrompts(file: string): EvalPrompt[] {
  const text = readFileSync(file, "utf8");
  const prompts: EvalPrompt[] = [];
  const lines = text.split(/\r?\n/);
  for (let index = 0; index < lines.length; index += 1) {
    const line = (lines[index] as string).trim();
    if (line === "") continue;
    let data: unknown;
    try {
      data = JSON.parse(line);
    } catch (error) {
      throw new Error(`${file} line ${index + 1}: invalid JSON (${message(error)})`);
    }
    if (typeof data !== "object" || data === null) {
      throw new Error(`${file} line ${index + 1}: expected a JSON object`);
    }
    prompts.push(data as EvalPrompt);
  }
  return prompts;
}

function loadCards(file: string): Card[] {
  if (!existsSync(file)) {
    throw new Error(`cards file not found: ${file}. Run "npm run build:cards" first.`);
  }
  const data: unknown = JSON.parse(readFileSync(file, "utf8"));
  if (!Array.isArray(data)) throw new Error(`${file} does not contain a card array`);
  return data as Card[];
}

function loadSplit(file: string): SplitSets {
  if (!existsSync(file)) {
    throw new Error(`split file not found: ${file}`);
  }
  return parseSplit(JSON.parse(readFileSync(file, "utf8")));
}

function loadResults(file: string): Map<string, PromptResult> {
  const done = new Map<string, PromptResult>();
  if (!existsSync(file)) return done;
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    if (line.trim() === "") continue;
    try {
      const result = JSON.parse(line) as PromptResult;
      if (typeof result.id === "string") done.set(result.id, result);
    } catch {
      // Ignore a torn last line (e.g. the run was interrupted mid-write).
    }
  }
  return done;
}

function describe(result: PromptResult): string {
  if (result.trivial) {
    return result.trivialCheck?.unchanged === true ? "trivial unchanged" : "trivial CHANGED";
  }
  const vsA = result.pairs?.vsA?.outcome ?? "?";
  const vsC = result.pairs?.vsC?.outcome ?? "?";
  const parts = [`B vs A ${vsA}`, `B vs C ${vsC}`];
  if (result.pairs?.vsD !== undefined) parts.push(`D vs B ${result.pairs.vsD.outcome ?? "?"}`);
  const suffix = result.errors.length > 0 ? `, ${result.errors.length} error(s)` : "";
  return `${parts.join(", ")}${suffix}`;
}

// ---------------------------------------------------------------------------
// Main

async function main(): Promise<void> {
  let args: EvalArgs;
  try {
    args = parseEvalArgs(process.argv.slice(2));
  } catch (error) {
    console.error(`eval: ${message(error)}\n\n${USAGE}`);
    process.exitCode = 1;
    return;
  }
  if (args.help) {
    console.log(USAGE);
    return;
  }

  const models = resolveModelConfigs(process.env);
  const allPrompts = loadPrompts(PROMPTS_FILE);
  const cards = loadCards(CARDS_FILE);
  const split = loadSplit(SPLIT_FILE);
  const splitProblems = validateSplit(split, allPrompts);
  if (splitProblems.length > 0) {
    console.error(`eval: eval/split.json is invalid:\n${splitProblems.map((problem) => `  - ${problem}`).join("\n")}`);
    process.exitCode = 1;
    return;
  }

  let prompts = allPrompts;
  const setKey = args.set;
  if (setKey !== "all") {
    const wanted = new Set(split[setKey]);
    prompts = prompts.filter((prompt) => wanted.has(prompt.id));
  }
  if (setKey === "holdout") {
    console.warn("");
    console.warn("==============================================================");
    console.warn("  Holdout: only run for a final report, never while tuning.");
    console.warn("==============================================================");
    console.warn("");
  }

  if (args.ids !== undefined && args.ids.length > 0) {
    const wanted = new Set(args.ids);
    prompts = prompts.filter((prompt) => wanted.has(prompt.id));
    const known = new Set(allPrompts.map((prompt) => prompt.id));
    const unknown = args.ids.filter((id) => !known.has(id));
    if (unknown.length > 0) console.warn(`Warning: unknown id(s): ${unknown.join(", ")}`);
  }
  if (args.limit !== undefined) prompts = prompts.slice(0, args.limit);
  if (prompts.length === 0) {
    console.error("eval: no prompts selected");
    process.exitCode = 1;
    return;
  }

  const date = today();
  const runDir =
    args.resume !== undefined
      ? resolve(args.resume)
      : join(RUNS_DIR, `${date}-${sanitizeLabel(args.label)}`);
  if (args.resume !== undefined && !existsSync(runDir)) {
    console.error(`eval: resume directory not found: ${runDir}`);
    process.exitCode = 1;
    return;
  }

  const resultsFile = join(runDir, "results.jsonl");
  const summaryFile = join(runDir, "summary.md");
  const cacheDir = join(runDir, "cache");
  mkdirSync(runDir, { recursive: true });
  mkdirSync(cacheDir, { recursive: true });

  const selfGrading = models.judge.model === models.rewriter.model;
  const effortLabel = (value: string | undefined) => (value === undefined || value === "" ? "(default)" : value);
  console.log(`Eval set:       ${args.set} (${prompts.length} prompt(s))`);
  console.log(`Ablation D:     ${args.noAblation ? "off" : "on"}`);
  console.log(`Rewriter model: ${models.rewriter.model}`);
  console.log(`Worker model:   ${models.worker.model}`);
  console.log(`Judge model:    ${models.judge.model}`);
  console.log(
    `Reasoning effort: rewriter ${effortLabel(models.rewriter.reasoningEffort)}, judge ${effortLabel(models.judge.reasoningEffort)}`,
  );
  if (selfGrading) console.warn("Warning: judge model equals rewriter model (self-grading).");

  const cache = makeCache(cacheDir);
  const bChat: ChatFn = async (config, system, user, signal) => {
    const reply = await cachedCall(cache, { config, system, user }, (raw) => {
      extractJsonValue(raw);
      return raw;
    }, signal);
    return reply.content;
  };
  const ctx: RunContext = {
    cards,
    cache,
    rewriter: models.rewriter,
    worker: models.worker,
    judge: models.judge,
    bChat,
    ablation: !args.noAblation,
  };

  const done = loadResults(resultsFile);
  if (done.size > 0) {
    console.log(`Resuming: ${done.size} prompt(s) already finished in ${runDir}`);
  }
  const queue = prompts.filter((prompt) => !done.has(prompt.id));
  console.log(`Running ${queue.length} of ${prompts.length} prompt(s) with concurrency ${args.concurrency}.`);

  let finished = done.size;
  const loop = async (): Promise<void> => {
    for (;;) {
      const prompt = queue.shift();
      if (prompt === undefined) return;
      let result: PromptResult;
      try {
        result = await runPrompt(prompt, ctx);
      } catch (error) {
        result = failedResult(prompt, error);
      }
      done.set(prompt.id, result);
      appendFileSync(resultsFile, `${JSON.stringify(result)}\n`, "utf8");
      finished += 1;
      console.log(`[${finished}/${prompts.length}] ${prompt.id}: ${describe(result)}`);
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, args.concurrency) }, () => loop()));

  const ordered = prompts
    .map((prompt) => done.get(prompt.id))
    .filter((result): result is PromptResult => result !== undefined);
  const summary = renderSummary({
    label: args.label,
    date,
    set: args.set,
    models: {
      rewriter: models.rewriter.model,
      worker: models.worker.model,
      judge: models.judge.model,
    },
    reasoningEffort: {
      rewriter: models.rewriter.reasoningEffort,
      judge: models.judge.reasoningEffort,
    },
    selfGrading,
    results: ordered,
    allCardIds: cards.map((card) => card.id),
    ablation: !args.noAblation,
  });
  writeFileSync(summaryFile, summary, "utf8");

  console.log("");
  console.log(`Results: ${resultsFile}`);
  console.log(`Summary: ${summaryFile}`);
}

main().catch((error: unknown) => {
  console.error(`eval: ${message(error)}`);
  process.exit(1);
});
