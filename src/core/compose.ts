import type { Question } from "./types.ts";

const CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u;
const TERMINAL = /[。！？.!?…]$/;

// Pure and instant: the original text, untouched, plus one sentence per answered question.
// Nothing answered → the original comes back byte-for-byte (no added full stop).
export function compose(original: string, questions: Question[], answers: Record<string, string>): string {
  const cjk = CJK.test(original);

  const added: string[] = [];
  for (const question of questions) {
    const answer = (answers[question.id] ?? "").trim();
    if (answer === "") continue;
    added.push(fillSentence(question.sentence, answer));
  }
  if (added.length === 0) return original;

  let base = original.replace(/\s+$/, "");
  if (base !== "" && !TERMINAL.test(base)) base += cjk ? "。" : ".";

  return [base, ...added].filter((part) => part !== "").join(cjk ? "" : " ");
}

// If the template already punctuates right after {answer}, drop the answer's own trailing punctuation
// ("数据库是 {answer}。" + "MySQL 8。" → "数据库是 MySQL 8。", not "。。").
const PUNCT = /[。！？.!?…，,；;：:、]+$/u;
function fillSentence(sentence: string, answer: string): string {
  const at = sentence.indexOf("{answer}");
  const after = sentence.slice(at + "{answer}".length);
  const value = /^[。！？.!?…，,；;：:、]/u.test(after) ? answer.replace(PUNCT, "") : answer;
  return sentence.replace("{answer}", () => value).trim();
}
