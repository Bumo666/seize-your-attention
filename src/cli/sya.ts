import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { loadCardsFromDir } from "../../scripts/build-cards.ts";
import { classify } from "../core/classify.ts";
import { selectCards } from "../core/select.ts";
import { rewrite } from "../core/rewrite.ts";
import type { ChatConfig } from "../core/llm.ts";
import type { Card } from "../core/types.ts";

const USAGE = `Usage:
  node src/cli/sya.ts [options] "<rough prompt>"
  echo "<rough prompt>" | node src/cli/sya.ts [options]

Options:
  --dry              classify and show selected cards only (no model call)
  --json             print the full result object as JSON
  --cards <path>     cards directory or dist/cards.json (default: dist/cards.json)
  -h, --help         show this help

Env for a real rewrite:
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

function readStdin(): string {
  try {
    return readFileSync(0, "utf8");
  } catch {
    return "";
  }
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const positional: string[] = [];
  let dry = false;
  let json = false;
  let cardsPath = "dist/cards.json";

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index] as string;
    if (arg === "--dry") {
      dry = true;
    } else if (arg === "--json") {
      json = true;
    } else if (arg === "--cards") {
      const value = args[index + 1];
      if (value === undefined) fail("--cards needs a path");
      cardsPath = value;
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

  const cards = loadCards(cardsPath);

  if (dry) {
    const { types, trivial } = classify(text);
    const selected = trivial ? [] : selectCards(cards, types);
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
}

main().catch((error: unknown) => {
  console.error(`sya: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
});
