// Top-1 accuracy of the keyword classifier on eval/prompts.jsonl.
// Dev ids are the tuning set; holdout is the frozen final check.
// Run with: node scripts/classify-accuracy.ts
import { readFileSync } from "node:fs";
import { classify } from "../src/core/classify.ts";
import type { TaskType } from "../src/core/types.ts";

interface EvalPrompt {
  id: string;
  type: TaskType;
  trivial: boolean;
  prompt: string;
}

interface Split {
  dev: string[];
  holdout: string[];
}

const root = new URL("..", import.meta.url);
const prompts: EvalPrompt[] = readFileSync(new URL("eval/prompts.jsonl", root), "utf8")
  .split("\n")
  .filter((line) => line.trim().length > 0)
  .map((line) => JSON.parse(line) as EvalPrompt);
const split = JSON.parse(readFileSync(new URL("eval/split.json", root), "utf8")) as Split;

function measure(name: keyof Split) {
  const ids = new Set(split[name]);
  const rows = prompts.filter((row) => ids.has(row.id) && !row.trivial);
  const misses: string[] = [];
  let correct = 0;
  for (const row of rows) {
    const got = classify(row.prompt).types[0];
    if (got === row.type) {
      correct += 1;
    } else {
      misses.push(`${row.id}: expected ${row.type}, got ${got} — ${row.prompt}`);
    }
  }
  return { correct, total: rows.length, misses };
}

function report(name: keyof Split) {
  const { correct, total, misses } = measure(name);
  const pct = total === 0 ? "0.0" : ((correct / total) * 100).toFixed(1);
  console.log(`${name} top-1: ${correct}/${total} (${pct}%)`);
  for (const miss of misses) console.log(`  miss ${miss}`);
}

report("dev");
report("holdout");
