import type { Question } from "./types.ts";

const CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u;
const TERMINAL = /[。！？.!?…]$/;

// Pure and instant: the original text, untouched, plus one sentence per answered question.
export function compose(original: string, questions: Question[], answers: Record<string, string>): string {
  const cjk = CJK.test(original);
  let base = original.replace(/\s+$/, "");
  if (base !== "" && !TERMINAL.test(base)) base += cjk ? "。" : ".";

  const added: string[] = [];
  for (const question of questions) {
    const answer = (answers[question.id] ?? "").trim();
    if (answer === "") continue;
    added.push(question.sentence.replace("{answer}", answer).trim());
  }

  return [base, ...added].filter((part) => part !== "").join(cjk ? "" : " ");
}
