# Design: elicit mode (v0.2)

Decided 2026-12-08 after `eval/RESULTS.md` showed that adding expert requirements makes one-shot chat answers worse.

## Idea

The biggest gain in a rough prompt is information **only the person knows** and didn't write: their database, their
data size, who reads the email, what they already tried. An AI assistant can't invent it; generic expert advice
can't replace it. So instead of rewriting, we **ask for it**.

- Hotkey → the panel shows 0–3 short questions, each with 2–4 one-click options and a free-text box.
- The person answers what they want (skipping is fine) and presses Enter.
- The request becomes: **original text, unchanged** + one short sentence per answered question.
- If nothing important is missing (or it's chat / a simple fact question): "Already clear", nothing changes.

Why this fits the research findings (`docs/research/2026-12-08-review.md`):
- **Intent preserved by construction** — the person's words are never edited; every added sentence is their own answer.
- **Auditable** — each question shows the card that motivated it ("an expert debugging a crash asks for the stack
  trace — pstack /fix-root-causes").
- **No invented facts** — the model proposes options; the person chooses.

## Engine contract

`elicit(text, cards, config) → { clear: boolean, questions: Question[], types, selectedCards, skipped?, error? }`

```ts
interface Question {
  id: string;            // q1..q3
  card_id: string | null; // card that motivated it; null = general common sense (shown as such)
  question: string;      // short, in the person's language
  options: string[];     // 2–4 likely answers, most common first
  sentence: string;      // template added when answered, contains "{answer}", person's voice
}
```

`compose(original, questions, answers) → string` — pure, local, instant: original (trailing space trimmed, a full stop
added if it ends without punctuation) + answered sentences with `{answer}` filled, in question order. Unanswered
questions add nothing. Never alters the original text.

Model prompt: `src/core/elicitPrompt.ts` (hand-written by the lead).

## Eval v3 — hidden context

Each real prompt gets 3–5 **hidden facts** the person knows but didn't write (`eval/hidden.jsonl`), at least two of
which change what a good answer looks like.

| Variant | Final prompt |
|---|---|
| A | original |
| B | elicit with selected cards → simulated person answers → compose |
| C | elicit with **no cards** (same prompt, empty card list) → answers → compose |
| D | elicit with random cards |
| O | oracle: original + all hidden facts written out (upper bound) |

- **Simulated person**: sees the original, the hidden facts and one question; answers ONLY from the hidden facts
  (pick an option or write a short answer); if the facts don't cover it, skips. Temperature 0.
- **Worker** (Step-5) answers each final prompt.
- **Judges**: Step-5 and gpt-6.2-sol (a second OpenAI-compatible relay), each sees original + hidden facts ("the person's real situation")
  and two anonymous answers in both orders: which better serves this person in their real situation?
- **Metrics**: B vs A, B vs C, D vs B win rates (ties half, bootstrap CI, per judge + agreement); share of the
  A→O gap that B closes; questions per prompt; **answerable rate** (questions the hidden facts could answer);
  trivial prompts must get zero questions; latency.
