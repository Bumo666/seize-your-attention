import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { basename, dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";
import { TASK_TYPES } from "../src/core/types.ts";
import type { Card, IntakeCard, TaskType } from "../src/core/types.ts";

const LICENSES = ["MIT", "anthropic-paraphrase"] as const;
const INTAKE_LICENSES = ["MIT", "anthropic-paraphrase", "original"] as const;
const ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*\.[a-z0-9]+(?:-[a-z0-9]+)*$/;
const INTAKE_ID_PATTERN = /^intake\.[a-z0-9]+(?:-[a-z0-9]+)*\.[a-z0-9]+(?:-[a-z0-9]+)*$/;

export interface CardError {
  file: string;
  reason: string;
}

export interface CardLoadResult {
  cards: Card[];
  errors: CardError[];
}

export interface IntakeLoadResult {
  cards: IntakeCard[];
  errors: CardError[];
}

export type CardValidation = { ok: true; card: Card } | { ok: false; errors: string[] };
export type IntakeValidation = { ok: true; card: IntakeCard } | { ok: false; errors: string[] };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isTaskType(value: unknown): value is TaskType {
  return typeof value === "string" && (TASK_TYPES as readonly string[]).includes(value);
}

export function validateCard(fileBase: string, data: unknown): CardValidation {
  if (!isRecord(data)) {
    return { ok: false, errors: ["card must be a YAML mapping"] };
  }

  const errors: string[] = [];

  for (const field of ["id", "title", "title_zh", "when", "skip_when", "add", "add_zh", "guard"]) {
    if (!isNonEmptyString(data[field])) {
      errors.push(`"${field}" is missing or not a non-empty string`);
    }
  }

  if (isNonEmptyString(data.id)) {
    if (!ID_PATTERN.test(data.id)) {
      errors.push(`"id" must look like <source-prefix>.<kebab-name>, got "${data.id}"`);
    }
    if (data.id !== fileBase) {
      errors.push(`"id" (${data.id}) must equal the file name (${fileBase})`);
    }
  }

  if (!isRecord(data.source)) {
    errors.push(`"source" is missing or not a mapping with name, url, license`);
  } else {
    if (!isNonEmptyString(data.source.name)) errors.push(`"source.name" is missing or not a string`);
    if (!isNonEmptyString(data.source.url)) {
      errors.push(`"source.url" is missing or not a string`);
    } else if (!/^https?:\/\//.test(data.source.url)) {
      errors.push(`"source.url" must start with http:// or https://`);
    }
    if (
      typeof data.source.license !== "string" ||
      !(LICENSES as readonly string[]).includes(data.source.license)
    ) {
      errors.push(`"source.license" must be one of: ${LICENSES.join(", ")}`);
    }
  }

  if (!Array.isArray(data.task_types)) {
    errors.push(`"task_types" is missing or not an array`);
  } else {
    if (data.task_types.length < 1 || data.task_types.length > 4) {
      errors.push(`"task_types" must have 1-4 items, got ${data.task_types.length}`);
    }
    const seen = new Set<string>();
    data.task_types.forEach((value, index) => {
      if (!isTaskType(value)) {
        errors.push(`"task_types[${index}]" is not a valid task type: ${JSON.stringify(value)}`);
      } else if (seen.has(value)) {
        errors.push(`"task_types" lists "${value}" more than once`);
      } else {
        seen.add(value);
      }
    });
  }

  if (!isRecord(data.example)) {
    errors.push(`"example" is missing or not a mapping with before and after`);
  } else {
    if (!isNonEmptyString(data.example.before)) errors.push(`"example.before" is missing or not a string`);
    if (!isNonEmptyString(data.example.after)) errors.push(`"example.after" is missing or not a string`);
  }

  if (data.weight !== 1 && data.weight !== 2 && data.weight !== 3) {
    errors.push(`"weight" must be 1, 2 or 3, got ${JSON.stringify(data.weight)}`);
  }

  if (errors.length > 0) return { ok: false, errors };

  const card: Card = {
    id: data.id as string,
    title: data.title as string,
    title_zh: data.title_zh as string,
    source: {
      name: (data.source as Record<string, unknown>).name as string,
      url: (data.source as Record<string, unknown>).url as string,
      license: (data.source as Record<string, unknown>).license as Card["source"]["license"],
    },
    task_types: data.task_types as TaskType[],
    when: data.when as string,
    skip_when: data.skip_when as string,
    add: data.add as string,
    add_zh: data.add_zh as string,
    guard: data.guard as string,
    example: {
      before: (data.example as Record<string, unknown>).before as string,
      after: (data.example as Record<string, unknown>).after as string,
    },
    weight: data.weight as Card["weight"],
  };
  return { ok: true, card };
}

export function validateIntakeCard(fileBase: string, data: unknown): IntakeValidation {
  if (!isRecord(data)) {
    return { ok: false, errors: ["intake card must be a YAML mapping"] };
  }

  const errors: string[] = [];

  for (const field of ["title", "title_zh", "ask", "ask_zh", "why", "skip_when"]) {
    if (!isNonEmptyString(data[field])) {
      errors.push(`"${field}" is missing or not a non-empty string`);
    }
  }

  if (!isNonEmptyString(data.id)) {
    errors.push(`"id" is missing or not a non-empty string`);
  } else {
    if (!INTAKE_ID_PATTERN.test(data.id)) {
      errors.push(`"id" must look like intake.<task_type>.<kebab-name>, got "${data.id}"`);
    }
    if (data.id !== `intake.${fileBase}`) {
      errors.push(`"id" (${data.id}) must equal "intake." + the file name (intake.${fileBase})`);
    }
    const idType = data.id.split(".")[1];
    if (idType !== undefined && !isTaskType(idType)) {
      errors.push(`"id" task type "${idType}" is not a valid task type`);
    }
  }

  if (!isRecord(data.source)) {
    errors.push(`"source" is missing or not a mapping with name, url, license`);
  } else {
    if (!isNonEmptyString(data.source.name)) errors.push(`"source.name" is missing or not a string`);
    if (!isNonEmptyString(data.source.url)) {
      errors.push(`"source.url" is missing or not a string`);
    } else if (!/^https?:\/\//.test(data.source.url)) {
      errors.push(`"source.url" must start with http:// or https://`);
    }
    if (
      typeof data.source.license !== "string" ||
      !(INTAKE_LICENSES as readonly string[]).includes(data.source.license)
    ) {
      errors.push(`"source.license" must be one of: ${INTAKE_LICENSES.join(", ")}`);
    }
  }

  if (!Array.isArray(data.task_types)) {
    errors.push(`"task_types" is missing or not an array`);
  } else {
    if (data.task_types.length < 1 || data.task_types.length > 3) {
      errors.push(`"task_types" must have 1-3 items, got ${data.task_types.length}`);
    }
    const seen = new Set<string>();
    data.task_types.forEach((value, index) => {
      if (!isTaskType(value)) {
        errors.push(`"task_types[${index}]" is not a valid task type: ${JSON.stringify(value)}`);
      } else if (seen.has(value)) {
        errors.push(`"task_types" lists "${value}" more than once`);
      } else {
        seen.add(value);
      }
    });
  }

  if (data.weight !== 1 && data.weight !== 2 && data.weight !== 3) {
    errors.push(`"weight" must be 1, 2 or 3, got ${JSON.stringify(data.weight)}`);
  }

  if (errors.length > 0) return { ok: false, errors };

  const card: IntakeCard = {
    id: data.id as string,
    title: data.title as string,
    title_zh: data.title_zh as string,
    source: {
      name: (data.source as Record<string, unknown>).name as string,
      url: (data.source as Record<string, unknown>).url as string,
      license: (data.source as Record<string, unknown>).license as IntakeCard["source"]["license"],
    },
    task_types: data.task_types as TaskType[],
    ask: data.ask as string,
    ask_zh: data.ask_zh as string,
    why: data.why as string,
    skip_when: data.skip_when as string,
    weight: data.weight as IntakeCard["weight"],
  };
  return { ok: true, card };
}

function findYamlFiles(dir: string): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    // cards/intake holds intake cards only; the work-card loader never reads them.
    if (entry.isDirectory() && entry.name !== "intake") found.push(...findYamlFiles(full));
    else if (entry.isFile() && entry.name.toLowerCase().endsWith(".yaml")) found.push(full);
  }
  return found.sort();
}

export function loadCardsFromDir(dir: string): CardLoadResult {
  const cards: Card[] = [];
  const errors: CardError[] = [];
  const owners = new Map<string, string>();

  let files: string[];
  try {
    files = findYamlFiles(dir);
  } catch (error) {
    errors.push({ file: dir, reason: `cannot read directory: ${(error as Error).message}` });
    return { cards, errors };
  }

  if (files.length === 0) {
    errors.push({ file: dir, reason: "no .yaml card files found" });
    return { cards, errors };
  }

  for (const file of files) {
    const fileBase = basename(file, extname(file));
    let data: unknown;
    try {
      data = parse(readFileSync(file, "utf8"));
    } catch (error) {
      errors.push({ file, reason: `invalid YAML: ${(error as Error).message}` });
      continue;
    }

    const result = validateCard(fileBase, data);
    if (!result.ok) {
      for (const reason of result.errors) errors.push({ file, reason });
      continue;
    }

    const owner = owners.get(result.card.id);
    if (owner !== undefined) {
      errors.push({ file, reason: `duplicate id "${result.card.id}" (already defined in ${owner})` });
      continue;
    }

    owners.set(result.card.id, file);
    cards.push(result.card);
  }

  cards.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return { cards, errors };
}

export function loadIntakeFromDir(dir: string): IntakeLoadResult {
  const cards: IntakeCard[] = [];
  const errors: CardError[] = [];
  const owners = new Map<string, string>();

  let files: string[];
  try {
    files = findYamlFiles(dir);
  } catch (error) {
    errors.push({ file: dir, reason: `cannot read directory: ${(error as Error).message}` });
    return { cards, errors };
  }

  for (const file of files) {
    const fileBase = basename(file, extname(file));
    let data: unknown;
    try {
      data = parse(readFileSync(file, "utf8"));
    } catch (error) {
      errors.push({ file, reason: `invalid YAML: ${(error as Error).message}` });
      continue;
    }

    const result = validateIntakeCard(fileBase, data);
    if (!result.ok) {
      for (const reason of result.errors) errors.push({ file, reason });
      continue;
    }

    const owner = owners.get(result.card.id);
    if (owner !== undefined) {
      errors.push({ file, reason: `duplicate id "${result.card.id}" (already defined in ${owner})` });
      continue;
    }

    owners.set(result.card.id, file);
    cards.push(result.card);
  }

  cards.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return { cards, errors };
}

function main(): void {
  const cardsDir = resolve("cards");
  const intakeDir = resolve(join("cards", "intake"));
  const outFile = resolve(join("dist", "cards.json"));
  const intakeOutFile = resolve(join("dist", "intake.json"));

  if (!existsSync(cardsDir)) {
    console.error(`Cards directory not found: ${cardsDir}`);
    process.exitCode = 1;
    return;
  }

  const work = loadCardsFromDir(cardsDir);
  const intake = existsSync(intakeDir) ? loadIntakeFromDir(intakeDir) : { cards: [], errors: [] };
  const errors = [...work.errors, ...intake.errors];
  if (errors.length > 0) {
    for (const error of errors) console.error(`${error.file}: ${error.reason}`);
    console.error(`Invalid card set (${errors.length} error(s)). Nothing written.`);
    process.exitCode = 1;
    return;
  }

  mkdirSync(dirname(outFile), { recursive: true });
  writeFileSync(outFile, `${JSON.stringify(work.cards, null, 2)}\n`, "utf8");
  writeFileSync(intakeOutFile, `${JSON.stringify(intake.cards, null, 2)}\n`, "utf8");
  console.log(`Wrote ${work.cards.length} cards to ${outFile}`);
  console.log(`Wrote ${intake.cards.length} intake cards to ${intakeOutFile}`);
}

if (process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
