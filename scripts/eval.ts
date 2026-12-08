// Eval runner (P2b). See docs/eval.md for the design and eval/README.md for usage.
//
// For every prompt: rewrite it with our cards (B), rewrite it with a generic
// baseline (C), check intent preservation for B and C, get answers to A/B/C
// from a worker model, then have a judge compare B against A and against C in
// both orders. Every model call is cached in the run directory so --resume can
// skip finished work.

import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chat } from "../src/core/llm.ts";
import type { Card } from "../src/core/types.ts";
import {
  parseEvalArgs,
  parseSplit,
  renderSummary,
  resolveModelConfigs,
  runPrompt,
  validateSplit,
} from "./eval-lib.ts";
import type { CallCache, EvalArgs, EvalPrompt, PromptResult, RunContext, SplitSets } from "./eval-lib.ts";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..");
const PROMPTS_FILE = join(ROOT, "eval", "prompts.jsonl");
const SPLIT_FILE = join(ROOT, "eval", "split.json");
const CARDS_FILE = join(ROOT, "dist", "cards.json");
const RUNS_DIR = join(ROOT, "eval", "runs");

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
  const ctx: RunContext = {
    cards,
    cache,
    rewriter: models.rewriter,
    worker: models.worker,
    judge: models.judge,
    chat,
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
