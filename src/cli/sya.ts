import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createInterface } from "node:readline/promises";
import { loadCardsFromDir, loadIntakeFromDir } from "../../scripts/build-cards.ts";
import { classify } from "../core/classify.ts";
import { selectCards } from "../core/select.ts";
import { rewrite } from "../core/rewrite.ts";
import { elicit } from "../core/elicit.ts";
import { compose } from "../core/compose.ts";
import type { ElicitResult } from "../core/elicit.ts";
import type { ChatConfig } from "../core/llm.ts";
import type { Card, IntakeCard } from "../core/types.ts";

const DEFAULT_INTAKE = "dist/intake.json";

const USAGE = `Usage:
  node src/cli/sya.ts [options] "<rough prompt>"
  echo "<rough prompt>" | node src/cli/sya.ts [options]

Options:
  --mode elicit|rewrite  elicit (default): ask for the missing facts; rewrite: old behavior
  --dry                  classify and show selected cards only (no model call)
  --json                 print the result object as JSON (never ask interactively)
  --cards <path>         cards directory or dist/cards.json (rewrite mode; default: dist/cards.json)
  --intake <path>        intake cards directory or dist/intake.json (elicit mode; default: dist/intake.json)
  -h, --help             show this help

Env for a real model call:
  SYA_BASE_URL, SYA_API_KEY, SYA_MODEL`;

function fail(message: string): never {
  console.error(`sya: ${message}`);
  process.exit(1);
}

function loadCards(target: string): Card[] {
  const fullPath = resolve(target);
  if (!existsSync(fullPath)) {
    fail(`cards path not found: ${target}. Run "npm run build:cards" first, or pass --cards <dir>.`);
  }

  if (fullPath.toLowerCase().endsWith(".json")) {
    let data: unknown;
    try {
      data = JSON.parse(readFileSync(fullPath, "utf8"));
    } catch (error) {
      fail(`cannot parse ${target}: ${(error as Error).message}`);
    }
    if (!Array.isArray(data)) fail(`${target} does not contain a card array`);
    return data as Card[];
  }

  const { cards, errors } = loadCardsFromDir(fullPath);
  if (errors.length > 0) {
    for (const error of errors) console.error(`${error.file}: ${error.reason}`);
    fail(`${errors.length} invalid card(s) in ${target}`);
  }
  if (cards.length === 0) fail(`no cards found in ${target}`);
  return cards;
}

function loadIntake(target: string): IntakeCard[] {
  const fullPath = resolve(target);
  if (!existsSync(fullPath)) {
    // The built intake file is optional: no intake cards yet is a valid empty set.
    if (target === DEFAULT_INTAKE) return [];
    fail(`intake path not found: ${target}. Run "npm run build:cards" first, or pass --intake <dir|json>.`);
  }

  if (fullPath.toLowerCase().endsWith(".json")) {
    let data: unknown;
    try {
      data = JSON.parse(readFileSync(fullPath, "utf8"));
    } catch (error) {
      fail(`cannot parse ${target}: ${(error as Error).message}`);
    }
    if (!Array.isArray(data)) fail(`${target} does not contain an intake card array`);
    return data as IntakeCard[];
  }

  const { cards, errors } = loadIntakeFromDir(fullPath);
  if (errors.length > 0) {
    for (const error of errors) console.error(`${error.file}: ${error.reason}`);
    fail(`${errors.length} invalid intake card(s) in ${target}`);
  }
  return cards;
}

function readStdin(): string {
  try {
    return readFileSync(0, "utf8");
  } catch {
    return "";
  }
}

async function askAnswers(result: ElicitResult): Promise<Record<string, string>> {
  const answers: Record<string, string> = {};
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    for (const question of result.questions) {
      console.log(`${question.id}. ${question.question}`);
      question.options.forEach((option, index) => console.log(`   ${index + 1}) ${option}`));
      const raw = (await rl.question("   Answer (number = option, text = free answer, empty = skip): ")).trim();
      if (raw === "") continue;
      const choice = /^\d+$/.test(raw) ? Number.parseInt(raw, 10) : -1;
      answers[question.id] =
        choice >= 1 && choice <= question.options.length ? (question.options[choice - 1] as string) : raw;
    }
  } finally {
    rl.close();
  }
  return answers;
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const positional: string[] = [];
  let dry = false;
  let json = false;
  let mode: "elicit" | "rewrite" = "elicit";
  let cardsPath = "dist/cards.json";
  let intakePath = DEFAULT_INTAKE;

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index] as string;
    if (arg === "--dry") {
      dry = true;
    } else if (arg === "--json") {
      json = true;
    } else if (arg === "--mode") {
      const value = args[index + 1];
      if (value !== "elicit" && value !== "rewrite") fail("--mode must be elicit or rewrite");
      mode = value;
      index += 1;
    } else if (arg === "--cards") {
      const value = args[index + 1];
      if (value === undefined) fail("--cards needs a path");
      cardsPath = value;
      index += 1;
    } else if (arg === "--intake") {
      const value = args[index + 1];
      if (value === undefined) fail("--intake needs a path");
      intakePath = value;
      index += 1;
    } else if (arg === "-h" || arg === "--help") {
      console.log(USAGE);
      return;
    } else if (arg.startsWith("--")) {
      fail(`unknown option: ${arg}\n\n${USAGE}`);
    } else {
      positional.push(arg);
    }
  }

  const text = (positional.length > 0 ? positional.join(" ") : readStdin()).trim();
  if (text === "") fail(`no prompt given\n\n${USAGE}`);

  if (dry) {
    const { types, trivial } = classify(text);
    const selected = trivial
      ? []
      : mode === "rewrite"
        ? selectCards(loadCards(cardsPath), types)
        : selectCards(loadIntake(intakePath), types);
    console.log(`Mode: ${mode}`);
    console.log(`Types: ${types.join(", ")}${trivial ? " (trivial: model skipped)" : ""}`);
    console.log(`Selected cards (${selected.length}):`);
    for (const card of selected) {
      console.log(`- ${card.id}  [weight ${card.weight}]  ${card.title_zh}`);
    }
    return;
  }

  const baseUrl = process.env.SYA_BASE_URL;
  const apiKey = process.env.SYA_API_KEY;
  const model = process.env.SYA_MODEL;
  const missing = [
    baseUrl === undefined || baseUrl === "" ? "SYA_BASE_URL" : "",
    apiKey === undefined || apiKey === "" ? "SYA_API_KEY" : "",
    model === undefined || model === "" ? "SYA_MODEL" : "",
  ].filter((name) => name !== "");
  if (missing.length > 0) fail(`missing env var(s): ${missing.join(", ")}`);

  const effort = process.env.SYA_REASONING_EFFORT;
  const config: ChatConfig = {
    baseUrl: baseUrl as string,
    apiKey: apiKey as string,
    model: model as string,
    ...(effort ? { reasoningEffort: effort } : {}),
  };

  const interactive = process.stdin.isTTY === true && !json;

  if (mode === "rewrite") {
    const cards = loadCards(cardsPath);
    const result = await rewrite(text, cards, config);

    if (json) {
      console.log(JSON.stringify(result, null, 2));
    } else {
      console.log(result.rewritten);
      const addedIds = [...new Set(result.additions.map((addition) => addition.card_id))];
      console.log("");
      console.log(`Added: ${addedIds.length > 0 ? addedIds.join(", ") : "(none)"}`);
      if (result.skipped !== undefined) console.log(`Skipped: ${result.skipped}`);
      if (result.error !== undefined) console.error(`Error: ${result.error}`);
    }

    if (result.error !== undefined) process.exitCode = 1;
    return;
  }

  const result = await elicit(text, loadIntake(intakePath), config);

  if (!interactive) {
    console.log(JSON.stringify(result, null, 2));
    if (result.error !== undefined) process.exitCode = 1;
    return;
  }

  if (result.error !== undefined) {
    console.error(`Error: ${result.error}`);
    process.exitCode = 1;
    return;
  }

  if (result.clear) {
    console.log(result.skipped === "trivial" ? "Already clear (trivial input)." : "Already clear.");
    return;
  }

  const answers = await askAnswers(result);
  console.log(compose(text, result.questions, answers));
}

main().catch((error: unknown) => {
  console.error(`sya: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
});
