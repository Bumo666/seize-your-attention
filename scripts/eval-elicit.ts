// Eval runner for elicit mode (P6c / v3). See docs/design-elicit.md ("Eval v3"),
// docs/eval.md and eval/README.md. The v2 rewriter eval (scripts/eval.ts) is
// unchanged; this runner is standalone and reuses scripts/eval-lib.ts helpers.
//
// For every non-trivial prompt it builds variants A (original), B (elicit with
// selected cards), C (elicit with no cards), D (elicit with seeded random cards)
// and O (oracle = original + all hidden facts), has a simulated person answer
// each question from the hidden facts, composes the final prompts, answers them
// with a worker, and has two judges compare B vs A, B vs C, D vs B and O vs A in
// both orders. Every model call is cached so --resume can skip finished work.

import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chat } from "../src/core/llm.ts";
import type { IntakeCard } from "../src/core/types.ts";
import { parseSplit, validateSplit } from "./eval-lib.ts";
import type { CallCache, EvalPrompt, SplitSets } from "./eval-lib.ts";
import { failedElicitResult, parseElicitArgs, renderSummary, resolveElicitModels, runElicitPrompt } from "./eval-elicit-lib.ts";
import type { ElicitArgs, ElicitPromptResult, ElicitRunContext, HiddenFacts } from "./eval-elicit-lib.ts";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..");
const PROMPTS_FILE = join(ROOT, "eval", "prompts.jsonl");
const SPLIT_FILE = join(ROOT, "eval", "split.json");
const HIDDEN_FILE = join(ROOT, "eval", "hidden.jsonl");
const CARDS_FILE = join(ROOT, "dist", "intake.json");
const RUNS_DIR = join(ROOT, "eval", "runs");

const USAGE = `Usage:
  node scripts/eval-elicit.ts --label <name> [options]

Options:
  --label <name>       required; results go to eval/runs/<YYYY-MM-DD>-<name>/
  --set <name>         dev | holdout | all (default dev)
  --no-ablation        skip the random-card ablation D (saves cost)
  --concurrency <n>    prompts to run in parallel (default 4)
  --ids <a,b,c>        only these prompt ids
  --resume <run dir>   append to an existing run dir, skipping finished prompts
  -h, --help           show this help

Env (keys are never printed):
  elicitor:  SYA_BASE_URL, SYA_API_KEY, SYA_MODEL, SYA_REASONING_EFFORT
  worker:    SYA_WORKER_BASE_URL, SYA_WORKER_API_KEY, SYA_WORKER_MODEL, SYA_WORKER_REASONING_EFFORT
             (each falls back to the matching SYA_ variable)
  person:    the worker model (temperature 0)
  judge 1:   the worker model (self-grading)
  judge 2:   SYA_JUDGE_BASE_URL, SYA_JUDGE_API_KEY, SYA_JUDGE_MODEL, SYA_JUDGE_REASONING_EFFORT,
             SYA_JUDGE_TIMEOUT_MS (default 90000), SYA_JUDGE_RPM (default 8)
             (only when SYA_JUDGE_MODEL is set; otherwise falls back to judge 1)`;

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
// Model call cache (same on-disk format as v2)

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

function loadIntake(file: string): IntakeCard[] {
  if (!existsSync(file)) {
    throw new Error(`intake file not found: ${file}. Run "npm run build:cards" first.`);
  }
  const data: unknown = JSON.parse(readFileSync(file, "utf8"));
  if (!Array.isArray(data)) throw new Error(`${file} does not contain an intake card array`);
  return data as IntakeCard[];
}

function loadSplit(file: string): SplitSets {
  if (!existsSync(file)) throw new Error(`split file not found: ${file}`);
  return parseSplit(JSON.parse(readFileSync(file, "utf8")));
}

function loadHidden(file: string): Map<string, HiddenFacts> {
  const map = new Map<string, HiddenFacts>();
  if (!existsSync(file)) return map;
  const text = readFileSync(file, "utf8");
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
    if (typeof data !== "object" || data === null) continue;
    const entry = data as { id?: unknown; hidden?: unknown; key?: unknown };
    if (typeof entry.id !== "string" || !Array.isArray(entry.hidden)) continue;
    const hidden = entry.hidden.filter((fact): fact is string => typeof fact === "string");
    const key = Array.isArray(entry.key)
      ? entry.key
          .filter((value): value is number => typeof value === "number" && Number.isInteger(value))
          .filter((value) => value >= 0 && value < hidden.length)
      : [];
    map.set(entry.id, { hidden, key });
  }
  return map;
}

function loadResults(file: string): Map<string, ElicitPromptResult> {
  const done = new Map<string, ElicitPromptResult>();
  if (!existsSync(file)) return done;
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    if (line.trim() === "") continue;
    try {
      const result = JSON.parse(line) as ElicitPromptResult;
      if (typeof result.id === "string") done.set(result.id, result);
    } catch {
      // Ignore a torn last line (the run was interrupted mid-write).
    }
  }
  return done;
}

function describe(result: ElicitPromptResult): string {
  if (result.trivial) {
    const count = result.trivialCheck?.questions ?? 0;
    return count === 0 ? "trivial, 0 questions" : `trivial, ${count} question(s) (EXPECTED 0)`;
  }
  const outcome = (key: "vsA" | "vsC" | "vsD" | "vsO"): string =>
    result.comparisons?.[key]?.identical === true
      ? "tie"
      : (result.comparisons?.[key]?.judges[0]?.outcome ?? "?");
  const count = (variant: "B" | "C" | "D"): number => result.questions?.[variant]?.length ?? 0;
  const parts = [`B/A ${outcome("vsA")}`, `B/C ${outcome("vsC")}`];
  if (result.comparisons?.vsD !== undefined) parts.push(`D/B ${outcome("vsD")}`);
  parts.push(`O/A ${outcome("vsO")}`, `q B${count("B")}/C${count("C")}/D${count("D")}`);
  const suffix = result.errors.length > 0 ? `, ${result.errors.length} error(s)` : "";
  return `${parts.join(", ")}${suffix}`;
}

// ---------------------------------------------------------------------------
// Main

async function main(): Promise<void> {
  let args: ElicitArgs;
  try {
    args = parseElicitArgs(process.argv.slice(2));
  } catch (error) {
    console.error(`eval-elicit: ${message(error)}\n\n${USAGE}`);
    process.exitCode = 1;
    return;
  }
  if (args.help) {
    console.log(USAGE);
    return;
  }

  const models = resolveElicitModels(process.env);
  const allPrompts = loadPrompts(PROMPTS_FILE);
  const cards = loadIntake(CARDS_FILE);
  const split = loadSplit(SPLIT_FILE);
  const hiddenById = loadHidden(HIDDEN_FILE);

  const splitProblems = validateSplit(split, allPrompts);
  if (splitProblems.length > 0) {
    console.error(`eval-elicit: eval/split.json is invalid:\n${splitProblems.map((problem) => `  - ${problem}`).join("\n")}`);
    process.exitCode = 1;
    return;
  }

  let prompts = allPrompts;
  if (args.set !== "all") {
    const wanted = new Set(split[args.set]);
    prompts = prompts.filter((prompt) => wanted.has(prompt.id));
  }
  if (args.set === "holdout") {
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
  if (prompts.length === 0) {
    console.error("eval-elicit: no prompts selected");
    process.exitCode = 1;
    return;
  }

  const missingHidden = prompts.filter((prompt) => !prompt.trivial && !hiddenById.has(prompt.id)).map((prompt) => prompt.id);
  if (missingHidden.length > 0) {
    console.warn(`Warning: no hidden facts for ${missingHidden.join(", ")}; oracle equals the original.`);
  }

  const date = today();
  const runDir =
    args.resume !== undefined ? resolve(args.resume) : join(RUNS_DIR, `${date}-${sanitizeLabel(args.label)}`);
  if (args.resume !== undefined && !existsSync(runDir)) {
    console.error(`eval-elicit: resume directory not found: ${runDir}`);
    process.exitCode = 1;
    return;
  }

  const resultsFile = join(runDir, "results.jsonl");
  const summaryFile = join(runDir, "summary.md");
  const cacheDir = join(runDir, "cache");
  mkdirSync(runDir, { recursive: true });
  mkdirSync(cacheDir, { recursive: true });

  const effortLabel = (value: string | undefined) => (value === undefined || value === "" ? "(default)" : value);
  const [judge1, judge2] = models.judges;
  console.log(`Elicit eval set: ${args.set} (${prompts.length} prompt(s))`);
  console.log(`Ablation D:      ${args.noAblation ? "off" : "on"}`);
  console.log(`Elicitor model:  ${models.elicitor.model}`);
  console.log(`Worker model:    ${models.worker.model}`);
  console.log(`Simulated person: ${models.simPerson.model}`);
  console.log(
    `Judges:          1: ${judge1.model} (worker, self-grading), 2: ${judge2.model}${models.judge2Configured ? "" : " (fallback to judge 1)"}`,
  );
  console.log(
    `Reasoning effort: elicitor ${effortLabel(models.elicitor.reasoningEffort)}, worker ${effortLabel(models.worker.reasoningEffort)}, judge 1 ${effortLabel(judge1.reasoningEffort)}, judge 2 ${effortLabel(judge2.reasoningEffort)}`,
  );
  if (!models.judge2Configured) console.warn("Warning: SYA_JUDGE_MODEL is not set; both judges use the worker model.");

  const ctx: ElicitRunContext = {
    cards,
    cache: makeCache(cacheDir),
    models,
    chat: models.judge2Configured ? throttledFor(judge2, chat) : chat,
    ablation: !args.noAblation,
  };

  const done = loadResults(resultsFile);
  if (done.size > 0) console.log(`Resuming: ${done.size} prompt(s) already finished in ${runDir}`);
  const queue = prompts.filter((prompt) => !done.has(prompt.id));
  console.log(`Running ${queue.length} of ${prompts.length} prompt(s) with concurrency ${args.concurrency}.`);

  let finished = done.size;
  const loop = async (): Promise<void> => {
    for (;;) {
      const prompt = queue.shift();
      if (prompt === undefined) return;
      const hidden = hiddenById.get(prompt.id) ?? { hidden: [], key: [] };
      let result: ElicitPromptResult;
      try {
        result = await runElicitPrompt(prompt, hidden, ctx);
      } catch (error) {
        result = failedElicitResult(prompt, hidden, error);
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
    .filter((result): result is ElicitPromptResult => result !== undefined);
  const summary = renderSummary({
    label: args.label,
    date,
    set: args.set,
    models: {
      elicitor: models.elicitor.model,
      worker: models.worker.model,
      simPerson: models.simPerson.model,
      judges: [judge1.model, judge2.model],
      judge2Configured: models.judge2Configured,
    },
    reasoningEffort: {
      elicitor: models.elicitor.reasoningEffort,
      worker: models.worker.reasoningEffort,
      judge1: judge1.reasoningEffort,
      judge2: judge2.reasoningEffort,
    },
    results: ordered,
    ablation: !args.noAblation,
  });
  writeFileSync(summaryFile, summary, "utf8");

  console.log("");
  console.log(`Results: ${resultsFile}`);
  console.log(`Summary: ${summaryFile}`);
}

main().catch((error: unknown) => {
  console.error(`eval-elicit: ${message(error)}`);
  process.exit(1);
});

// The second judge's relay allows ~10 requests per minute per key. Serialise calls to judge 2, space them by
// 60 s / SYA_JUDGE_RPM (default 8), and wait out an HTTP 429 instead of burning retry attempts.
function throttledFor(judge: { baseUrl: string; model: string }, inner: typeof chat): typeof chat {
  const rpm = Number(process.env.SYA_JUDGE_RPM ?? "8") || 8;
  const gapMs = Math.ceil(60_000 / rpm);
  let chain: Promise<unknown> = Promise.resolve();
  let last = 0;
  const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));
  return (config, system, user, signal) => {
    if (config.baseUrl !== judge.baseUrl || config.model !== judge.model) return inner(config, system, user, signal);
    const run = chain.then(async () => {
      for (let tries = 0; ; tries += 1) {
        const wait = last + gapMs - Date.now();
        if (wait > 0) await sleep(wait);
        last = Date.now();
        try {
          return await inner(config, system, user, signal);
        } catch (error) {
          if (tries >= 4 || !/429/.test(String(error))) throw error;
          await sleep(65_000);
        }
      }
    });
    chain = run.catch(() => undefined);
    return run;
  };
}
