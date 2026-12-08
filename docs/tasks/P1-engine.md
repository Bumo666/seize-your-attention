# Task P1 — Rewrite engine (TypeScript core + CLI)

Project: "Seize Your Attention" — rewrites a rough prompt into a better one using "rule cards" (expert know-how).
Read `README.md`, `docs/card-spec.md` and `src/core/systemPrompt.ts` first.

**Do not edit**: `src/core/systemPrompt.ts` (hand-written, owned by the lead), anything in `cards/`, `sources/`, `docs/`.
**Do not** install packages or use the network. Dependencies already installed: `typescript`, `vitest`, `yaml`, `@types/node`.
Node is v26 (runs `.ts` files directly with type stripping). Stay inside this project folder.

## Constraint: `src/core/` must run in a browser

Everything under `src/core/` will be bundled into a Chrome extension later and ported to C++ later:
no Node APIs (`fs`, `path`, `process`) in `src/core/`; use `fetch`; keep the logic plain and small.

## Build

1. `tsconfig.json` — strict, ES2022, moduleResolution bundler, `noEmit` (we type-check only).
2. `scripts/build-cards.ts` — read every `cards/**/*.yaml`, validate against the spec (all fields present, types,
   `task_types` from the fixed list, id == file name, unique ids, weight 1–3), and write `dist/cards.json`
   (array, sorted by id). On any invalid card: print file + reason for each, exit code 1, write nothing.
   Also export the validation function so tests can call it.
3. `src/core/types.ts` — `Card` type matching the spec; `TaskType` union.
4. `src/core/classify.ts` — `classify(text): { types: TaskType[]; trivial: boolean }`.
   Keyword/regex rules for Chinese and English (e.g. 报错/bug/error/traceback → debugging; 重构/refactor → refactor;
   论文/文献/实验/paper → research; 文案/润色/邮件/essay → writing; 数据/csv/excel/统计 → data; 学/解释/explain → learning;
   界面/设计/UI/logo → design; agent/自动化/工作流/Claude Code → agent; 代码/函数/脚本/code/python → coding).
   Up to 3 types, ordered by strength; fall back to `general`. `trivial: true` for greetings, thanks, very short
   (< 6 Chinese chars or < 4 English words) inputs, or plain factual questions with no task verb.
5. `src/core/select.ts` — `selectCards(cards, types, max = 5): Card[]`. Score = weight + 2 per matching task type
   (first type counts 3). Deterministic tie-break by id. Return [] if no card scores a type match.
6. `src/core/llm.ts` — `chat(config, system, user, signal?)` for any OpenAI-compatible `/chat/completions` endpoint.
   `config = { baseUrl, apiKey, model, timeoutMs = 30000, temperature = 0.3 }`. Clear error messages for HTTP errors,
   timeout, and empty response. Never log the API key.
7. `src/core/rewrite.ts` — `rewrite(text, cards, config, opts?)`:
   classify → if trivial return `{ unchanged: true, rewritten: text, additions: [], skipped: "trivial" }` without
   calling the model → selectCards → if none, same with `skipped: "no-cards"` → call model with
   `buildSystemPrompt` / `buildUserMessage` → parse JSON (tolerate a ```json fence) → validate: every `card_id` must be
   one of the selected cards (drop others); if JSON is broken, return unchanged with `error`. Also return the
   selected card ids and the detected types. The LLM call must be injectable (pass a `chat` function in opts) so tests
   never touch the network.
8. `src/cli/sya.ts` — `node src/cli/sya.ts "帮我写个爬虫"` (or text on stdin). Reads `dist/cards.json`, config from env
   `SYA_BASE_URL`, `SYA_API_KEY`, `SYA_MODEL`. Prints the rewritten prompt, then a short "Added:" list with card ids.
   `--json` prints the full result object. `--dry` prints classify + selected cards without calling the model.
9. `package.json` scripts: `build:cards`, `test` (vitest run), `typecheck` (tsc), `sya`.
10. Tests in `tests/` with fixtures in `tests/fixtures/cards/` (write 6–8 small valid cards yourself + a few invalid
    ones). Cover: card validation (good + each kind of bad), classify (at least 15 cases, Chinese and English,
    including trivial ones), select (ordering, max, empty), rewrite with a fake chat (good JSON, fenced JSON, broken
    JSON, unknown card_id dropped, trivial skip makes zero calls), llm.ts with a stubbed `fetch` (HTTP 401, timeout).

## Done when

- `npm run typecheck` and `npm test` both pass; report the test count.
- `node src/cli/sya.ts --dry "帮我重构这个 C++ 项目"` works against `tests/fixtures/cards` (allow `--cards <path>`).
- Short summary of files created. Do not create a git commit.
