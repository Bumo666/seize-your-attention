<div align="center">

# Seize Your Attention

**Press `Alt+Shift+S` in any AI prompt box. Instead of rewriting your rough prompt, it asks you the one to three things an expert would want to know first — then appends your answers to your own words.**

[![CI](https://github.com/Bumo666/seize-your-attention/actions/workflows/ci.yml/badge.svg)](https://github.com/Bumo666/seize-your-attention/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
![Manifest V3](https://img.shields.io/badge/Chrome%20%2F%20Edge-Manifest%20V3-4285F4?logo=googlechrome&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)

[Why](#why-ask-instead-of-rewrite) ·
[How it works](#how-it-works) ·
[Evaluation](#evaluation) ·
[Quick start](#quick-start) ·
[Development](#development) ·
[中文](README.zh-CN.md)

</div>

<p align="center">
  <img src="docs/img/demo.en.webp" alt="Seize Your Attention asking three questions about a rough SQL prompt and appending the answers" width="800" />
  <br />
  <sub>The questions are a real Step-5 reply, recorded once and replayed on a demo stage (<a href="scripts/record-demo.mjs">scripts/record-demo.mjs</a>, <a href="demo/recorded-reply.en.json">recorded reply</a>). The two SQL answers at the end are that model's real replies to the prompt as typed and after asking (<a href="demo/recorded-answers.en.json">recorded answers</a>). Your text stays as typed; only your answers are appended.</sub>
</p>

<details>
<summary>Dark theme preview</summary>
<br />
<p align="center">
  <img src="docs/img/ask-panel-dark.en.webp" alt="Seize Your Attention dark theme panel with one-click options and source links" width="520" />
  <br />
  <sub>Dark theme panel showing one-click options, free-text inputs, source links, and live prompt preview.</sub>
</p>
</details>

---

## Why ask instead of rewrite

Most "prompt enhancer" tools rewrite your prompt into a longer one. We built that first — 48 rule cards distilled from Anthropic's prompting guides and poteto's pstack, woven into your prompt by an LLM — and measured it.

**It made answers worse.** In blind pairwise judging, rewritten prompts lost to the original **2 wins / 9 losses**. The extra "expert requirements" made answers longer and more cautious, and the assistant in a chat box has no code, data, or tools to act on them.

What a rough prompt is actually missing is information only you have: the database is MySQL, cancelled orders don't count, the crash happens while erasing from a vector inside a loop. An assistant cannot guess that, and no amount of rewording adds it. So Seize Your Attention **asks for it** instead.

## Features

- **Never edits your text** — Your original wording stays untouched. Each added sentence comes strictly from your own answers (pick a one-click option or type freely), with a live preview before anything is inserted.
- **Grounded in expert checklists** — Every question shows which expert checklist item it came from, with a direct link to the source (53 intake cards in [`cards/intake/`](cards/intake/)).
- **Stays out of your way** — Clear or casual prompts get no questions at all.
- **Safe and reversible** — Nothing is ever sent automatically. Press `Ctrl+Enter` to write back to the prompt box, and `Ctrl+Z` to restore your original prompt.
- **Bring your own key, or try offline** — Works in Chrome and Edge (Manifest V3) with any OpenAI-compatible API, or without an API key in clearly labelled mock mode.
- **Classic rewrite mode included** — The original rewrite mode (48 work cards in [`cards/anthropic`](cards/anthropic) and [`cards/pstack`](cards/pstack)) remains available in settings.

## How it works

```mermaid
flowchart TD
    A["Your rough prompt (Alt+Shift+S)"] --> B["53 intake cards: what experts ask before starting"]
    B --> C1
    subgraph LLM ["One LLM call"]
        C1["1. Imagine 3 different people who could have typed this"] --> C2["2. Draft candidate questions from the checklist & rate their impact"]
        C2 --> C3["3. Keep ≤ 3 high-impact questions that split those people apart"]
    end
    C3 --> D["Panel: one-click options + free text, live preview"]
    D --> E["Ctrl+Enter: original + your answers, written back safely"]
```

The intake cards distill what experts ask before starting from pstack playbooks and Anthropic prompting docs — paraphrased in our own words and linked back to their sources.

<details>
<summary>Research & design background</summary>

- **Question selection**: Follows the clarification literature on interpretation divergence and expected value of information — see [`docs/research/2026-12-09-clarify-literature.md`](docs/research/2026-12-09-clarify-literature.md).
- **Intake cards**: All 53 YAML cards and their source links live in [`cards/intake/`](cards/intake/); the research behind them is in [`docs/research/2026-12-09-intake-research.md`](docs/research/2026-12-09-intake-research.md).
- **Rewrite mode**: The 48 work cards remain in [`cards/anthropic`](cards/anthropic) and [`cards/pstack`](cards/pstack) and can be toggled in settings.

</details>

## Evaluation

[`scripts/eval-elicit.ts`](scripts/eval-elicit.ts) evaluates the full loop on **60 realistic rough prompts** across 10 task types plus **10 trivial ones**, split into dev and holdout sets.

Each prompt carries 3–5 **hidden facts** known only to the user. A simulated user answers the tool's questions using only those facts; a model answers the resulting prompt; two judges from different model families compare answers blind, in both orders, knowing the user's real situation.

| Variant | Final prompt |
|---|---|
| A | your original prompt |
| B | Seize Your Attention (questions with intake cards → answers appended) |
| C | same, without intake cards |
| O | oracle: original + all hidden facts (upper bound) |
| A′ | the original answered a second time (noise floor) |

**Holdout results** (30 real prompts never used while tuning; config frozen before the run; elicitor, worker and simulated user: Step-5; win rate counts ties as half, 95% paired-bootstrap CI):

| Comparison | Judge 1 (Step-5) | Judge 2 (gpt-6.2-sol) |
|---|---|---|
| **B vs A** — asking vs. your original | **70.0%** [56.7, 81.7] | **63.3%** [50.0, 76.7] |
| B vs A′ — both answered in the same run | 66.7% [53.3, 80.0] | 68.3% [53.3, 81.7] |
| A′ vs A — noise floor | 48.3% | 45.0% |
| O vs A — oracle ceiling | 100% | 96.7% |
| B vs C — intake cards vs. no cards | 55.0% [38.3, 71.7] | 48.3% [31.7, 65.0] |

- Asking 0–3 questions and appending the answers clearly beats the original prompt, well above the noise floor, and both judges agree.
- It closes about 33–46% of the gap to the oracle. 9 of 10 trivial prompts got no questions; median latency is 6.6 s.
- **What did not hold up:** on the holdout set, the intake cards did **not** beat letting the model choose questions on its own (B vs C is a tie). The cards still make every question traceable to a cited checklist item, but we do not claim they improve answers.

All runs, raw results, and the mistakes we found in our own evaluation are documented in [`eval/RESULTS.md`](eval/RESULTS.md).

## Quick start

There are two ways to run it:

- **Mock mode** shows the whole flow with canned questions from the local cards. It needs no key and makes no network calls, so start here.
- **Real mode** asks a real model, which needs **your own** API key. The extension ships with **no** key, and it never uses anyone else's.

Try mock mode locally:

```bash
npm install
npm run build:ext        # → extension/dist
npm run demo             # demo page on http://localhost:5178
```

1. Open `chrome://extensions` in Chrome or Edge and turn on **Developer mode**.
2. Click **Load unpacked** and select `extension/dist`.
3. Open `http://localhost:5178`, focus any prompt box, and press `Alt+Shift+S`.
4. With no key configured, click **Try mock mode**. The panel is marked "Mock · no AI call".

For a step-by-step walkthrough, see [`docs/demo-v0.1.md`](docs/demo-v0.1.md).

## Configuration

- **Mock mode (no key)**: Canned questions from the local cards, zero network requests, clearly labelled in the panel. Use it to try the panel and the keyboard flow.
- **Real mode (your own key)**: In the extension settings, enter the base URL, API key and model of any OpenAI-compatible provider you have an account with. The key is stored only in your browser (`chrome.storage.local`, not synced). Prompts go only to the host you entered, and nothing passes through a server of ours, because there is none. For the CLI, set `SYA_BASE_URL`, `SYA_API_KEY` and `SYA_MODEL`.
- **Ask vs. rewrite mode**: **Ask mode** (default, 53 intake cards) asks up to 3 clarifying questions and appends your answers to your original text. Classic **rewrite mode** (48 work cards) is available in settings if you prefer full prompt rewriting.

## Development

```bash
npm run typecheck && npm test          # strict TypeScript, unit tests
npm run test:e2e                       # real Chromium + fake model server, no key
npm run test:sites                     # opt-in: real sites signed out (Duck.ai, Gemini, Kimi, Qwen), mock mode, never sends
npm run pack:ext                       # Chrome Web Store zip → dist/store/
node scripts/record-demo.mjs --lang en # re-record the README demo from a saved real reply
npm run sya -- "your rough prompt"     # CLI (SYA_BASE_URL / SYA_API_KEY / SYA_MODEL)
node scripts/eval-elicit.ts --help     # evaluation
```

```text
seize-your-attention/
├── src/
│   ├── core/          # engine: classify, intake selection, elicit, compose, rewrite, LLM client
│   └── cli/           # CLI entry (sya.ts)
├── extension/         # Manifest V3 Chrome / Edge extension (builds to extension/dist)
├── cards/
│   ├── intake/        # 53 intake cards (YAML, validated at build)
│   ├── anthropic/     # work cards distilled from Anthropic docs
│   └── pstack/        # work cards distilled from pstack
├── eval/              # prompts, hidden facts, runs, RESULTS.md
├── scripts/           # card & extension builders, demo server, eval-elicit.ts
├── tests/e2e/         # end-to-end tests in real Chromium
├── tests/sites/       # opt-in checks on real chat sites (mock mode)
└── docs/              # design, card spec, research, task briefs, demo guide
```

<details>
<summary>What CI runs on every push and PR</summary>

Defined in [`.github/workflows/ci.yml`](.github/workflows/ci.yml) (Node 26 on `ubuntu-latest`):

1. `npm ci`
2. `npm run typecheck` (strict TypeScript)
3. `npm test` (Vitest unit tests)
4. `npm run build:ext` (validate/build cards and bundle extension)
5. Playwright Chromium end-to-end test (`tests/e2e/extension.e2e.mjs`) against a local fake model server (no API key)

</details>

## Roadmap

- [x] Holdout evaluation (see [Evaluation](#evaluation))
- [x] Automated checks on real sites that work signed out (`npm run test:sites`)
- [ ] Hands-on testing on signed-in sites (ChatGPT / Claude), checklist in [`docs/manual-test.zh-CN.md`](docs/manual-test.zh-CN.md)
- [ ] Chrome Web Store release
- [ ] Windows desktop version
- [ ] Coding-agent prompts

## Sources and licenses

| Source | License | How it is used |
|---|---|---|
| [pstack](https://github.com/backnotprop/pstack) by poteto | MIT | Distilled and linked; notice in [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md) |
| Anthropic prompt engineering docs and engineering blog | © Anthropic | Ideas paraphrased in our own words (no copied sentences); each card links the original |
| [Inter](https://github.com/rsms/inter) font by Rasmus Andersson | SIL OFL 1.1 | Bundled unmodified for the panel; license ships with the extension |

## Acknowledgements

- **[pstack](https://github.com/backnotprop/pstack)** by poteto for the open-source playbooks that informed the intake and work cards.
- **Anthropic's prompt engineering docs and engineering blog** for foundational prompting principles referenced across the cards.
- Built by **Bumo666** with a team of AI agents (Claude as lead; DeepSeek, Step, MiniMax, and Gemini models as workers) — see [`docs/collaboration-log.md`](docs/collaboration-log.md).

## License

MIT — see [`LICENSE`](LICENSE).
