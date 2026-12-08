import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  BASELINE_SYSTEM,
  IDENTICAL_REASON,
  INTENT_SYSTEM,
  PAIR_SYSTEM,
  PLACEHOLDER_SYSTEM,
  WORKER_MAX_TOKENS,
  WORKER_SYSTEM,
  bootstrapMeanCI,
  buildFillUser,
  buildIntentUser,
  buildPairUser,
  cardUsage,
  combineOrders,
  countOutcomes,
  extractJsonValue,
  hasPlaceholders,
  identicalPairCount,
  intentKept,
  intentStats,
  lengthRatioStats,
  meanCardsUsed,
  median,
  outcomeValues,
  p90,
  parseEvalArgs,
  parseIntentReply,
  parsePairReply,
  parseRewriteReply,
  parseSplit,
  renderSummary,
  resolveModelConfigs,
  rewriteLatencyStats,
  runPrompt,
  seededRandomCards,
  trivialStats,
  unchangedShare,
  validateSplit,
  winByType,
  winRateWithTies,
  winStats,
} from "../scripts/eval-lib.ts";
import type { ChatConfig } from "../src/core/llm.ts";
import type { Card } from "../src/core/types.ts";
import type {
  CallCache,
  EvalPrompt,
  PairResult,
  PromptResult,
  RunContext,
  SplitSets,
} from "../scripts/eval-lib.ts";

function makeResult(overrides: Partial<PromptResult> & { id: string }): PromptResult {
  const base: PromptResult = {
    id: overrides.id,
    type: "coding",
    lang: "en",
    trivial: false,
    prompt: "write a python script",
    variants: { A: "write a python script", B: "write a python script and run a sample first" },
    rewrite: {
      text: "write a python script and run a sample first",
      unchanged: false,
      additions: [],
      selectedCards: [],
      latencyMs: 100,
    },
    errors: [],
  };
  return { ...base, ...overrides };
}

function pair(outcome?: PairResult["outcome"]): PairResult {
  if (outcome === undefined) return { error: "judge failed" };
  return {
    outcome,
    orders: [
      { winner: "1", reason: "a" },
      { winner: "2", reason: "b" },
    ],
    latencyMs: 10,
  };
}

describe("parseEvalArgs", () => {
  it("fills in defaults", () => {
    expect(parseEvalArgs(["--label", "smoke"])).toEqual({
      help: false,
      label: "smoke",
      limit: undefined,
      concurrency: 4,
      ids: undefined,
      resume: undefined,
      set: "dev",
      noAblation: false,
    });
  });

  it("parses every option", () => {
    const args = parseEvalArgs([
      "--label",
      " full ",
      "--limit",
      "5",
      "--concurrency",
      "2",
      "--ids",
      "a, b ,c",
      "--resume",
      "eval/runs/old",
      "--set",
      "holdout",
      "--no-ablation",
    ]);
    expect(args).toEqual({
      help: false,
      label: "full",
      limit: 5,
      concurrency: 2,
      ids: ["a", "b", "c"],
      resume: "eval/runs/old",
      set: "holdout",
      noAblation: true,
    });
  });

  it("allows --help without a label", () => {
    expect(parseEvalArgs(["--help"]).help).toBe(true);
    expect(parseEvalArgs(["-h"]).help).toBe(true);
  });

  it("requires a label", () => {
    expect(() => parseEvalArgs([])).toThrow(/--label is required/);
    expect(() => parseEvalArgs(["--label", "  "])).toThrow(/--label is required/);
  });

  it("rejects bad numbers, missing values and unknown flags", () => {
    expect(() => parseEvalArgs(["--label", "x", "--limit", "0"])).toThrow(/positive integer/);
    expect(() => parseEvalArgs(["--label", "x", "--concurrency", "abc"])).toThrow(/positive integer/);
    expect(() => parseEvalArgs(["--label"])).toThrow(/needs a value/);
    expect(() => parseEvalArgs(["--label", "x", "--set", "test"])).toThrow(/dev, holdout, all/);
    expect(() => parseEvalArgs(["--label", "x", "--nope"])).toThrow(/unknown option/);
    expect(() => parseEvalArgs(["stray"])).toThrow(/unexpected argument/);
  });
});

describe("resolveModelConfigs", () => {
  it("falls worker and judge back to the SYA_ variables", () => {
    const configs = resolveModelConfigs({
      SYA_BASE_URL: "http://rewriter/v1",
      SYA_API_KEY: "rk",
      SYA_MODEL: "rewriter-model",
    });
    expect(configs.rewriter).toEqual({
      baseUrl: "http://rewriter/v1",
      apiKey: "rk",
      model: "rewriter-model",
    });
    expect(configs.worker).toEqual(configs.rewriter);
    expect(configs.judge).toEqual(configs.rewriter);
  });

  it("uses SYA_JUDGE_* for worker and judge when set", () => {
    const configs = resolveModelConfigs({
      SYA_BASE_URL: "http://rewriter/v1",
      SYA_API_KEY: "rk",
      SYA_MODEL: "rewriter-model",
      SYA_JUDGE_BASE_URL: "http://judge/v1",
      SYA_JUDGE_API_KEY: "jk",
      SYA_JUDGE_MODEL: "judge-model",
    });
    expect(configs.rewriter.model).toBe("rewriter-model");
    expect(configs.worker).toEqual({ baseUrl: "http://judge/v1", apiKey: "jk", model: "judge-model" });
    expect(configs.judge).toEqual(configs.worker);
  });

  it("reports missing variables", () => {
    expect(() => resolveModelConfigs({})).toThrow(/missing env var/);
    expect(() => resolveModelConfigs({})).toThrow(/SYA_BASE_URL/);
    expect(() =>
      resolveModelConfigs({ SYA_BASE_URL: "http://x", SYA_API_KEY: "", SYA_MODEL: "m" }),
    ).toThrow(/SYA_API_KEY/);
  });
});

describe("extractJsonValue", () => {
  it("parses plain, fenced and prose-wrapped JSON", () => {
    expect(extractJsonValue('{"a":1}')).toEqual({ a: 1 });
    expect(extractJsonValue('```json\n{"a":2}\n```')).toEqual({ a: 2 });
    expect(extractJsonValue('Sure, here it is: {"a":3} hope that helps')).toEqual({ a: 3 });
    expect(extractJsonValue("```\n[1, 2]\n```")).toEqual([1, 2]);
  });

  it("throws on non-JSON", () => {
    expect(() => extractJsonValue("not json at all")).toThrow(/not valid JSON/);
  });
});

describe("intent judge parsing", () => {
  it("parses a valid reply", () => {
    const verdict = parseIntentReply(
      '{"kept":[true,false],"added":[false,true],"other_new_goals":["do more"],"quality_additions":["add tests"]}',
      2,
      2,
    );
    expect(verdict).toEqual({
      kept: [true, false],
      added: [false, true],
      other_new_goals: ["do more"],
      quality_additions: ["add tests"],
    });
  });

  it("treats quality_additions as optional", () => {
    const verdict = parseIntentReply(
      '{"kept":[true],"added":[false],"other_new_goals":[]}',
      1,
      1,
    );
    expect(verdict.quality_additions).toEqual([]);
  });

  it("drops blank quality_additions entries", () => {
    const verdict = parseIntentReply(
      '{"kept":[],"added":[],"other_new_goals":[],"quality_additions":[" add a disclaimer ",""]}',
      0,
      0,
    );
    expect(verdict.quality_additions).toEqual(["add a disclaimer"]);
  });

  it("tolerates fences and blank other_new_goals entries", () => {
    const verdict = parseIntentReply(
      '```json\n{"kept":[true],"added":[false],"other_new_goals":[""]}\n```',
      1,
      1,
    );
    expect(verdict.other_new_goals).toEqual([]);
  });

  it("rejects wrong lengths and types", () => {
    const raw = '{"kept":[true],"added":[false],"other_new_goals":[]}';
    expect(() => parseIntentReply(raw, 2, 1)).toThrow(/kept.*expected 2/);
    expect(() => parseIntentReply(raw, 1, 2)).toThrow(/added.*expected 2/);
    expect(() =>
      parseIntentReply('{"kept":["yes"],"added":[],"other_new_goals":[]}', 1, 0),
    ).toThrow(/only booleans/);
    expect(() =>
      parseIntentReply('{"kept":[],"added":[],"other_new_goals":[1]}', 0, 0),
    ).toThrow(/only strings/);
    expect(() => parseIntentReply('{"kept":[true]}', 1, 1)).toThrow(/not an array/);
  });

  it("treats the verdict as kept only when everything passes", () => {
    expect(intentKept({ kept: [true], added: [false], other_new_goals: [], quality_additions: [] })).toBe(true);
    expect(intentKept({ kept: [false], added: [false], other_new_goals: [], quality_additions: [] })).toBe(false);
    expect(intentKept({ kept: [true], added: [true], other_new_goals: [], quality_additions: [] })).toBe(false);
    expect(intentKept({ kept: [true], added: [false], other_new_goals: ["x"], quality_additions: [] })).toBe(false);
    // Quality additions are reported, never a failure.
    expect(intentKept({ kept: [true], added: [false], other_new_goals: [], quality_additions: ["add tests"] })).toBe(
      true,
    );
  });
});

describe("pairwise judge parsing and combination", () => {
  it("parses winner and reason", () => {
    expect(parsePairReply('{"winner":"2","reason":"more focused"}')).toEqual({
      winner: "2",
      reason: "more focused",
    });
    expect(parsePairReply("```json\n{\"winner\":\"tie\",\"reason\":\"same\"}\n```").winner).toBe("tie");
  });

  it("rejects bad winners and empty reasons", () => {
    expect(() => parsePairReply('{"winner":"3","reason":"x"}')).toThrow(/invalid winner/);
    expect(() => parsePairReply('{"winner":"1"}')).toThrow(/missing a reason/);
    expect(() => parsePairReply("[]")).toThrow(/not a JSON object/);
  });

  it("wins only when B wins both orders, loses only when it loses both", () => {
    expect(combineOrders("1", "2")).toBe("win");
    expect(combineOrders("2", "1")).toBe("loss");
    expect(combineOrders("1", "1")).toBe("tie");
    expect(combineOrders("2", "2")).toBe("tie");
    expect(combineOrders("tie", "1")).toBe("tie");
    expect(combineOrders("2", "tie")).toBe("tie");
    expect(combineOrders("tie", "tie")).toBe("tie");
  });
});

describe("math helpers", () => {
  it("computes medians", () => {
    expect(median([])).toBeUndefined();
    expect(median([5])).toBe(5);
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 3, 2])).toBe(2.5);
  });

  it("computes p90 with nearest-rank", () => {
    expect(p90([])).toBeUndefined();
    expect(p90([5])).toBe(5);
    expect(p90([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])).toBe(9);
  });
});

describe("metrics", () => {
  it("counts outcomes and ignores rows without an outcome", () => {
    const counts = countOutcomes([pair("win"), pair("win"), pair("tie"), pair("loss"), pair(), undefined]);
    expect(counts).toMatchObject({ win: 2, tie: 1, loss: 1, total: 4, errors: 1 });
    expect(counts.winRate).toBeCloseTo(0.5);
    expect(countOutcomes([]).winRate).toBe(0);
  });

  it("computes overall and per-type win rates", () => {
    const results = [
      makeResult({ id: "c1", type: "coding", pairs: { vsA: pair("win"), vsC: pair("loss") } }),
      makeResult({ id: "c2", type: "coding", pairs: { vsA: pair("loss"), vsC: pair("tie") } }),
      makeResult({ id: "w1", type: "writing", pairs: { vsA: pair("tie"), vsC: pair("win") } }),
      makeResult({ id: "w2", type: "writing" }),
      makeResult({ id: "t1", type: "general", trivial: true, trivialCheck: { unchanged: true } }),
    ];

    expect(winStats(results, "vsA")).toMatchObject({ win: 1, tie: 1, loss: 1, total: 3 });
    expect(winStats(results, "vsC")).toMatchObject({ win: 1, tie: 1, loss: 1, total: 3 });

    const rows = winByType(results);
    expect(rows.map((row) => row.type)).toEqual(["coding", "writing"]);
    expect(rows[0]?.vsA).toMatchObject({ win: 1, loss: 1, total: 2 });
    expect(rows[0]?.vsC).toMatchObject({ loss: 1, tie: 1, total: 2 });
    expect(rows[1]?.vsA).toMatchObject({ tie: 1, total: 1 });
    expect(rows[1]?.vsC).toMatchObject({ win: 1, total: 1 });
  });

  it("summarises intent checks for B and C", () => {
    const kept = { kept: [true], added: [false], other_new_goals: [], quality_additions: [] };
    const failed = { kept: [false], added: [false], other_new_goals: [], quality_additions: [] };
    const results = [
      makeResult({ id: "trivial", trivial: true, intent: undefined }),
      makeResult({
        id: "ok-b-fail-c",
        intent: { B: { ok: true, verdict: kept }, C: { ok: true, verdict: failed } },
      }),
      makeResult({ id: "fail-b", intent: { B: { ok: true, verdict: failed } } }),
      makeResult({ id: "error-b", intent: { B: { ok: false, error: "boom" } } }),
    ];

    expect(intentStats(results)).toEqual({
      bChecked: 2,
      bKept: 1,
      bFailures: ["fail-b"],
      bErrors: ["error-b"],
      bQualityAdditions: [],
      cChecked: 1,
      cKept: 0,
      cFailures: ["ok-b-fail-c"],
      cErrors: [],
      cQualityAdditions: [],
    });
  });

  it("counts trivial prompts left alone", () => {
    const results = [
      makeResult({ id: "t1", trivial: true, trivialCheck: { unchanged: true } }),
      makeResult({ id: "t2", trivial: true, trivialCheck: { unchanged: false } }),
      makeResult({ id: "t3", trivial: true }),
      makeResult({ id: "real" }),
    ];
    expect(trivialStats(results)).toEqual({
      total: 3,
      checked: 2,
      unchanged: 1,
      failures: ["t2", "t3"],
    });
  });

  it("computes length ratios for B and C, skipping failed and trivial rows", () => {
    const results = [
      makeResult({
        id: "r1",
        prompt: "1234567890",
        variants: { A: "1234567890", B: "1234567890", C: "12345" },
        baseline: { text: "12345", latencyMs: 10 },
      }),
      makeResult({
        id: "r2",
        prompt: "1234567890",
        variants: { A: "1234567890", B: "x".repeat(30), C: "x".repeat(20) },
        baseline: { text: "x".repeat(20), latencyMs: 10 },
      }),
      makeResult({ id: "r3", prompt: "12345", rewrite: { ...makeResult({ id: "x" }).rewrite, error: "boom" } }),
      makeResult({ id: "t1", trivial: true, prompt: "1234" }),
    ];

    const b = lengthRatioStats(results, "B");
    expect(b.count).toBe(2);
    expect(b.median).toBe(2); // ratios 1 and 3
    expect(b.p90).toBe(3);

    const c = lengthRatioStats(results, "C");
    expect(c.count).toBe(2);
    expect(c.median).toBe(1.25); // ratios 0.5 and 2
    expect(c.p90).toBe(2);
  });

  it("computes rewrite latency for successful real prompts", () => {
    const results = [
      makeResult({ id: "a", rewrite: { ...makeResult({ id: "x" }).rewrite, latencyMs: 100 } }),
      makeResult({ id: "b", rewrite: { ...makeResult({ id: "x" }).rewrite, latencyMs: 300 } }),
      makeResult({ id: "c", rewrite: { ...makeResult({ id: "x" }).rewrite, latencyMs: 900, error: "boom" } }),
      makeResult({ id: "t", trivial: true, rewrite: { ...makeResult({ id: "x" }).rewrite, latencyMs: 5 } }),
    ];
    expect(rewriteLatencyStats(results)).toEqual({ count: 2, median: 200, p90: 300 });
  });

  it("averages distinct cards used per real prompt", () => {
    const results = [
      makeResult({
        id: "a",
        rewrite: {
          ...makeResult({ id: "x" }).rewrite,
          additions: [
            { card_id: "card.one", text: "1" },
            { card_id: "card.one", text: "2" },
            { card_id: "card.two", text: "3" },
          ],
        },
      }),
      makeResult({ id: "b" }),
      makeResult({ id: "t", trivial: true }),
    ];
    expect(meanCardsUsed(results)).toBe(1);
    expect(meanCardsUsed([makeResult({ id: "t", trivial: true })])).toBeUndefined();
  });

  it("ranks card usage and finds never-used cards", () => {
    const results = [
      makeResult({
        id: "a",
        rewrite: {
          ...makeResult({ id: "x" }).rewrite,
          additions: [
            { card_id: "card.one", text: "1" },
            { card_id: "card.one", text: "2" },
            { card_id: "card.two", text: "3" },
          ],
        },
      }),
      makeResult({
        id: "b",
        rewrite: {
          ...makeResult({ id: "x" }).rewrite,
          additions: [{ card_id: "card.one", text: "1" }],
        },
      }),
    ];
    const usage = cardUsage(results, ["card.one", "card.two", "card.three"]);
    expect(usage.counts).toEqual({ "card.one": 2, "card.two": 1 });
    expect(usage.mostUsed).toEqual([
      { id: "card.one", count: 2 },
      { id: "card.two", count: 1 },
    ]);
    expect(usage.neverUsed).toEqual(["card.three"]);

    const many = ["c00", "c01", "c02", "c03", "c04", "c05", "c06", "c07", "c08", "c09", "c10", "c11"];
    const allUsed = makeResult({
      id: "all",
      rewrite: {
        ...makeResult({ id: "x" }).rewrite,
        additions: many.map((id) => ({ card_id: id, text: "t" })),
      },
    });
    expect(cardUsage([allUsed], many).mostUsed).toHaveLength(10);
  });
});

describe("judge prompt builders", () => {
  it("includes the request, rewrite and numbered constraints", () => {
    const user = buildIntentUser("ORIGINAL", "REWRITTEN", ["keep this"], ["not this"]);
    expect(user).toContain("ORIGINAL");
    expect(user).toContain("REWRITTEN");
    expect(user).toContain("1. keep this");
    expect(user).toContain("1. not this");
    expect(user).not.toContain("(none)");
  });

  it("shows only the original request to the pairwise judge, plus both answers", () => {
    const user = buildPairUser("ORIGINAL REQUEST", "ANSWER ONE", "ANSWER TWO");
    expect(user).toContain("ORIGINAL REQUEST");
    expect(user).toContain("ANSWER ONE");
    expect(user).toContain("ANSWER TWO");
    expect(user).not.toContain("REWRITTEN");
  });

  it("keeps the spec wording for the baselines", () => {
    expect(BASELINE_SYSTEM).toBe(
      "You improve a request someone is about to send to an AI assistant. Keep their goal, scope and every detail they gave; never add new goals or decide matters of taste for them. Add only what would clearly help an expert do this exact task well. If the request is already clear or is casual chat, return it unchanged. Same language. Reply with the improved request only.",
    );
    expect(WORKER_SYSTEM).toContain("[square brackets]");
  });
});

describe("renderSummary", () => {
  it("renders every metric section with counts, failures and card tables", () => {
    const results = [
      makeResult({
        id: "real-1",
        type: "coding",
        prompt: "short prompt",
        variants: { A: "short prompt", B: "a much longer rewritten prompt", C: "another rewrite" },
        rewrite: {
          text: "a much longer rewritten prompt",
          unchanged: false,
          additions: [{ card_id: "card.one", text: "add" }],
          selectedCards: ["card.one"],
          latencyMs: 250,
        },
        baseline: { text: "another rewrite", latencyMs: 200 },
        intent: {
          B: { ok: true, verdict: { kept: [true], added: [false], other_new_goals: [], quality_additions: [] } },
          C: { ok: true, verdict: { kept: [false], added: [false], other_new_goals: [], quality_additions: [] } },
        },
        answers: {
          A: { text: "a", latencyMs: 1 },
          B: { text: "b", latencyMs: 1 },
          C: { text: "c", latencyMs: 1 },
        },
        pairs: { vsA: pair("win"), vsC: pair("loss") },
      }),
      makeResult({ id: "trivial-1", trivial: true, trivialCheck: { unchanged: true } }),
      makeResult({
        id: "bad-1",
        errors: ["rewrite B: boom"],
        rewrite: {
          text: "write a python script",
          unchanged: true,
          additions: [],
          selectedCards: [],
          latencyMs: 500,
          error: "boom",
        },
      }),
    ];

    const summary = renderSummary({
      label: "demo",
      date: "2026-12-07",
      models: { rewriter: "re-writer", worker: "worker-model", judge: "judge-model" },
      selfGrading: true,
      results,
      allCardIds: ["card.one", "card.two"],
    });

    expect(summary).toContain("# Eval run: demo");
    expect(summary).toContain("Rewriter model: re-writer");
    expect(summary).toContain("Judge model: judge-model");
    expect(summary).toContain("self-grading");
    expect(summary).toContain("## M1 Intent kept");
    expect(summary).toContain("| B (ours) | 1 | 1 | 100.0% |");
    expect(summary).toContain("| C (baseline) | 0 | 1 | 0.0% |");
    expect(summary).toContain("B intent failures: none");
    expect(summary).toContain("## M2 Trivial left alone");
    expect(summary).toContain("1 / 1");
    expect(summary).toContain("## M3 Answer win rate");
    expect(summary).toContain("B vs A: 1 win / 0 tie / 0 loss");
    expect(summary).toContain("B vs C: 0 win / 0 tie / 1 loss");
    expect(summary).toContain("| coding | 1/0/0 | 0/0/1 |");
    expect(summary).toContain("## M4 Length ratio");
    expect(summary).toContain("## M5 Cost");
    expect(summary).toContain("median 250 ms");
    expect(summary).toContain("Mean cards used: 0.50");
    expect(summary).toContain("### Most used (top 10)");
    expect(summary).toContain("| card.one | 1 |");
    expect(summary).toContain("### Never used");
    expect(summary).toContain("- card.two");
    expect(summary).toContain("bad-1: rewrite B: boom");
  });

  it("says none in empty sections", () => {
    const summary = renderSummary({
      label: "empty",
      date: "2026-12-07",
      models: { rewriter: "r", worker: "w", judge: "j" },
      selfGrading: false,
      results: [],
      allCardIds: ["card.one"],
    });
    expect(summary).toContain("None.");
    expect(summary).not.toContain("self-grading");
    expect(summary).toContain("- card.one");
  });

  it("renders set, reasoning effort, D comparison and holdout limitation", () => {
    const results = [
      makeResult({
        id: "real-1",
        type: "coding",
        variants: { A: "a", B: "b", C: "c", D: "d" },
        baseline: { text: "c", latencyMs: 1 },
        rewriteD: { text: "d", unchanged: false, additions: [], selectedCards: [], latencyMs: 1 },
        pairs: { vsA: pair("win"), vsC: pair("tie"), vsD: pair("loss") },
      }),
    ];
    const summary = renderSummary({
      label: "v2",
      date: "2026-12-08",
      set: "holdout",
      models: { rewriter: "r", worker: "w", judge: "j" },
      reasoningEffort: { rewriter: "low" },
      selfGrading: false,
      results,
      allCardIds: [],
      ablation: true,
    });
    expect(summary).toContain("Eval set: holdout");
    expect(summary).toContain("Reasoning effort: rewriter low, judge (default)");
    expect(summary).toContain("D vs B: 0 win / 0 tie / 1 loss");
    expect(summary).toContain("| Task type | B vs A (W/T/L) | B vs C (W/T/L) | D vs B (W/T/L) |");
    expect(summary).toContain("## Limitations");
    expect(summary).toContain("holdout run");
  });
});

function evalPrompt(id: string, type = "coding", trivial = false): EvalPrompt {
  return { id, type, lang: "en", trivial, prompt: "p", must_keep: [], must_not_add: [] };
}

function makeCard(id: string): Card {
  return {
    id,
    title: id,
    title_zh: id,
    source: { name: "n", url: "https://example.com", license: "MIT" },
    task_types: ["coding"],
    when: "w",
    skip_when: "s",
    add: "a",
    add_zh: "a",
    guard: "g",
    example: { before: "b", after: "a" },
    weight: 1,
  };
}

function loadJsonl(file: URL): EvalPrompt[] {
  return readFileSync(file, "utf8")
    .split(/\r?\n/)
    .filter((line) => line.trim() !== "")
    .map((line) => JSON.parse(line) as EvalPrompt);
}

describe("eval split", () => {
  function valid(): { prompts: EvalPrompt[]; split: SplitSets } {
    const prompts = ["01", "02", "03", "04", "05", "06"].map((n) => evalPrompt(`coding-${n}`));
    prompts.push(evalPrompt("trivial-01", "general", true));
    return {
      prompts,
      split: {
        dev: ["coding-01", "coding-02", "coding-03", "trivial-01"],
        holdout: ["coding-04", "coding-05", "coding-06", "trivial-01"],
      },
    };
  }

  it("parses a split object and rejects malformed input", () => {
    expect(parseSplit({ dev: ["a"], holdout: ["b"] })).toEqual({ dev: ["a"], holdout: ["b"] });
    expect(() => parseSplit([])).toThrow(/JSON object/);
    expect(() => parseSplit({ dev: "a" })).toThrow(/dev/);
    expect(() => parseSplit({ dev: [1], holdout: [] })).toThrow(/non-empty id strings/);
  });

  it("accepts a valid 3/3 split with trivial ids in both sets", () => {
    const { prompts, split } = valid();
    expect(validateSplit(split, prompts)).toEqual([]);
  });

  it("reports unknown ids", () => {
    const { prompts } = valid();
    const problems = validateSplit(
      {
        dev: ["coding-01", "coding-02", "coding-03", "ghost"],
        holdout: ["coding-04", "coding-05", "coding-06"],
      },
      prompts,
    );
    expect(problems.join("; ")).toMatch(/ghost/);
  });

  it("flags a non-trivial id in both sets but allows trivial overlap", () => {
    const { prompts } = valid();
    const overlap = validateSplit(
      {
        dev: ["coding-01", "coding-02", "coding-03", "coding-04"],
        holdout: ["coding-04", "coding-05", "coding-06"],
      },
      prompts,
    );
    expect(overlap.join("; ")).toMatch(/in both dev and holdout/);
  });

  it("flags a wrong per-type count", () => {
    const { prompts } = valid();
    const problems = validateSplit(
      { dev: ["coding-01", "coding-02"], holdout: ["coding-04", "coding-05", "coding-06"] },
      prompts,
    );
    expect(problems.join("; ")).toMatch(/expected 3\/3/);
  });

  it("validates the real split.json against prompts.jsonl", () => {
    const split = parseSplit(
      JSON.parse(readFileSync(new URL("../eval/split.json", import.meta.url), "utf8")),
    );
    const prompts = loadJsonl(new URL("../eval/prompts.jsonl", import.meta.url));
    expect(validateSplit(split, prompts)).toEqual([]);
    const dev = new Set(split.dev);
    const holdout = new Set(split.holdout);
    for (const trivial of prompts.filter((prompt) => prompt.trivial)) {
      expect(dev.has(trivial.id)).toBe(true);
      expect(holdout.has(trivial.id)).toBe(true);
    }
  });
});

describe("seeded random card sampling", () => {
  const cards = Array.from({ length: 40 }, (_, index) => makeCard(`card-${index}`));

  it("is deterministic for the same seed and respects the count", () => {
    const first = seededRandomCards(cards, 10, "coding-01").map((card) => card.id);
    const second = seededRandomCards(cards, 10, "coding-01").map((card) => card.id);
    expect(first).toEqual(second);
    expect(first).toHaveLength(10);
    expect(new Set(first).size).toBe(10);
    for (const id of first) expect(cards.map((card) => card.id)).toContain(id);
  });

  it("changes with the seed and clamps out-of-range counts", () => {
    const a = seededRandomCards(cards, 10, "coding-01").map((card) => card.id);
    const b = seededRandomCards(cards, 10, "coding-02").map((card) => card.id);
    expect(a).not.toEqual(b);
    expect(seededRandomCards(cards, 0, "x")).toEqual([]);
    expect(seededRandomCards(cards, 100, "x")).toHaveLength(40);
  });
});

describe("confidence intervals and win rate", () => {
  it("counts ties as half", () => {
    const counts = countOutcomes([pair("win"), pair("win"), pair("tie"), pair("tie")]);
    expect(winRateWithTies(counts)).toBeCloseTo(0.75);
    expect(winRateWithTies(countOutcomes([]))).toBe(0);
  });

  it("gives [1,1] when every prompt wins", () => {
    expect(bootstrapMeanCI([1, 1, 1, 1])).toEqual({ low: 1, high: 1 });
    expect(bootstrapMeanCI([])).toBeUndefined();
  });

  it("covers 0.5 for a balanced set and is reproducible", () => {
    const values = [1, 0, 1, 0, 1, 0, 1, 0];
    const ci = bootstrapMeanCI(values);
    expect(ci).toBeDefined();
    expect(ci!.low).toBeLessThanOrEqual(0.5);
    expect(ci!.high).toBeGreaterThanOrEqual(0.5);
    expect(bootstrapMeanCI(values)).toEqual(ci);
  });

  it("derives one value per decided prompt", () => {
    const results = [
      makeResult({ id: "a", pairs: { vsA: pair("win") } }),
      makeResult({ id: "b", pairs: { vsA: pair("tie") } }),
      makeResult({ id: "c", pairs: { vsA: pair("loss") } }),
      makeResult({ id: "d", pairs: { vsA: pair() } }),
    ];
    expect(outcomeValues(results, "vsA")).toEqual([1, 0.5, 0]);
  });
});

describe("should-change but unchanged", () => {
  it("measures B via the unchanged flag and C via text equality", () => {
    const base = makeResult({ id: "x" }).rewrite;
    const results = [
      makeResult({ id: "b-same", rewrite: { ...base, unchanged: true } }),
      makeResult({ id: "b-changed", rewrite: { ...base, unchanged: false } }),
      makeResult({ id: "b-error", rewrite: { ...base, error: "boom" } }),
      makeResult({
        id: "c-same",
        prompt: "ping",
        variants: { A: "ping", B: "ping2", C: "ping" },
        baseline: { text: "ping", latencyMs: 1 },
      }),
      makeResult({
        id: "c-changed",
        prompt: "ping",
        variants: { A: "ping", B: "ping3", C: "ping better" },
        baseline: { text: "ping better", latencyMs: 1 },
      }),
      makeResult({ id: "trivial", trivial: true }),
    ];

    const b = unchangedShare(results, "B");
    expect(b.eligible).toBe(4);
    expect(b.unchanged).toBe(1);
    expect(b.ids).toEqual(["b-same"]);
    expect(b.rate).toBe(0.25);

    const c = unchangedShare(results, "C");
    expect(c.eligible).toBe(2);
    expect(c.unchanged).toBe(1);
    expect(c.ids).toEqual(["c-same"]);
  });
});

describe("parseRewriteReply (ablation D)", () => {
  it("keeps only offered card ids in additions", () => {
    const reply = parseRewriteReply(
      '{"unchanged":false,"rewritten":"better","additions":[{"card_id":"c1","text":"t"},{"card_id":"c2","text":"u"}]}',
      ["c1"],
    );
    expect(reply).toEqual({
      unchanged: false,
      rewritten: "better",
      additions: [{ card_id: "c1", text: "t" }],
    });
  });

  it("tolerates fences and rejects junk", () => {
    expect(
      parseRewriteReply('```json\n{"unchanged":true,"rewritten":"x","additions":[]}\n```', []).unchanged,
    ).toBe(true);
    expect(() => parseRewriteReply("not json", [])).toThrow(/not valid JSON/);
  });
});

// ---------------------------------------------------------------------------
// Pipeline tests (fake chat: no network)

interface FakeCall {
  config: ChatConfig;
  system: string;
  user: string;
}

function memoryCache(): CallCache {
  const store = new Map<string, string>();
  return {
    get: (key) => store.get(key),
    set: (key, value) => {
      store.set(key, value);
    },
  };
}

function fakeContext(
  respond: (call: FakeCall) => string,
  options: { workerEffort?: string; ablation?: boolean } = {},
): { ctx: RunContext; calls: FakeCall[] } {
  const calls: FakeCall[] = [];
  const ctx: RunContext = {
    cards: [makeCard("card.one"), makeCard("card.two")],
    cache: memoryCache(),
    rewriter: { baseUrl: "http://rewriter/v1", apiKey: "k", model: "rewriter" },
    worker: {
      baseUrl: "http://worker/v1",
      apiKey: "k",
      model: "worker",
      ...(options.workerEffort === undefined ? {} : { reasoningEffort: options.workerEffort }),
    },
    judge: { baseUrl: "http://judge/v1", apiKey: "k", model: "judge" },
    chat: async (config, system, user) => {
      const call: FakeCall = { config, system, user };
      calls.push(call);
      return respond(call);
    },
    ablation: options.ablation ?? false,
  };
  return { ctx, calls };
}

const UNCHANGED_REWRITE = '{"unchanged":true,"rewritten":"ignored","additions":[]}';
const INTENT_NONE = '{"kept":[],"added":[],"other_new_goals":[]}';

function codingPrompt(prompt: string, id = "coding-pipe"): EvalPrompt {
  return { id, type: "coding", lang: "en", trivial: false, prompt, must_keep: [], must_not_add: [] };
}

describe("identical variants share one answer", () => {
  it("auto-ties identical prompts with one worker call and no pair-judge call", async () => {
    const prompt = codingPrompt("write a python script");
    const { ctx, calls } = fakeContext((call) => {
      if (call.system === WORKER_SYSTEM) return "the answer";
      if (call.system === BASELINE_SYSTEM) return prompt.prompt; // C == A
      if (call.system === INTENT_SYSTEM) return INTENT_NONE;
      if (call.system === PAIR_SYSTEM) return '{"winner":"tie","reason":"x"}';
      return UNCHANGED_REWRITE; // B == A
    });

    const result = await runPrompt(prompt, ctx);

    expect(result.variants.B).toBe(prompt.prompt);
    expect(result.pairs?.vsA).toMatchObject({
      outcome: "tie",
      identical: true,
      reason: IDENTICAL_REASON,
    });
    expect(result.pairs?.vsA?.orders).toBeUndefined();
    // Identical B/C/A all reuse A's answer, so the worker runs once.
    const workerCalls = calls.filter((call) => call.system === WORKER_SYSTEM);
    expect(workerCalls).toHaveLength(1);
    expect(workerCalls[0]?.user).toBe(prompt.prompt);
    expect(result.answers?.B).toBe(result.answers?.A);
    expect(result.answers?.C).toBe(result.answers?.A);
    // No blind comparison is judged for identical variants.
    expect(calls.filter((call) => call.system === PAIR_SYSTEM)).toHaveLength(0);
  });
});

describe("placeholder filling", () => {
  const original = "Write a function that reads a [format] file";
  const filled = "Write a function that reads a CSV file";

  it("detects bracketed placeholders and builds the fill prompt", () => {
    expect(hasPlaceholders(original)).toBe(true);
    expect(hasPlaceholders("Write a function that reads a CSV file")).toBe(false);
    const user = buildFillUser("ORIGINAL", "REWRITE [x]");
    expect(user).toContain("ORIGINAL");
    expect(user).toContain("REWRITE [x]");
  });

  it("fills once and sends the filled text to the worker", async () => {
    const prompt = codingPrompt(original, "coding-placeholder");
    const { ctx, calls } = fakeContext((call) => {
      if (call.system === PLACEHOLDER_SYSTEM) return filled;
      if (call.system === WORKER_SYSTEM) return "the answer";
      if (call.system === BASELINE_SYSTEM) return original;
      if (call.system === INTENT_SYSTEM) return INTENT_NONE;
      return UNCHANGED_REWRITE;
    });

    const result = await runPrompt(prompt, ctx);

    expect(calls.filter((call) => call.system === PLACEHOLDER_SYSTEM)).toHaveLength(1);
    const workerCalls = calls.filter((call) => call.system === WORKER_SYSTEM);
    expect(workerCalls).toHaveLength(1);
    expect(workerCalls[0]?.user).toBe(filled);
    expect(workerCalls.some((call) => hasPlaceholders(call.user))).toBe(false);
    expect(result.filledText).toEqual({ A: filled, B: filled, C: filled });
    expect(result.answers?.A?.text).toBe("the answer");
  });
});

describe("worker budget", () => {
  it("uses 3000 tokens and retries an empty reply without reasoning effort", async () => {
    const prompt = codingPrompt("write a python script", "coding-worker");
    let firstWorker = true;
    const { ctx, calls } = fakeContext(
      (call) => {
        if (call.system === WORKER_SYSTEM) {
          if (firstWorker) {
            firstWorker = false;
            return ""; // empty reply on the first attempt
          }
          return "the answer";
        }
        if (call.system === BASELINE_SYSTEM) return prompt.prompt;
        if (call.system === INTENT_SYSTEM) return INTENT_NONE;
        return UNCHANGED_REWRITE;
      },
      { workerEffort: "low" },
    );

    const result = await runPrompt(prompt, ctx);

    expect(result.answers?.A?.text).toBe("the answer");
    const workerCalls = calls.filter((call) => call.system === WORKER_SYSTEM);
    expect(workerCalls).toHaveLength(2);
    expect(workerCalls[0]?.config.reasoningEffort).toBe("low");
    expect(workerCalls[0]?.config.maxTokens).toBe(WORKER_MAX_TOKENS);
    expect(workerCalls[1]?.config.reasoningEffort).toBeUndefined();
    expect(workerCalls[1]?.config.maxTokens).toBe(WORKER_MAX_TOKENS);
  });
});

describe("non-identical headline metric", () => {
  it("excludes identical auto-ties and reports them separately", () => {
    const autoTie: PairResult = { outcome: "tie", identical: true, reason: IDENTICAL_REASON, latencyMs: 0 };
    const results = [
      makeResult({ id: "same", pairs: { vsA: autoTie } }),
      makeResult({ id: "win", pairs: { vsA: pair("win") } }),
      makeResult({ id: "loss", pairs: { vsA: pair("loss") } }),
    ];

    expect(identicalPairCount(results, "vsA")).toBe(1);
    expect(winStats(results, "vsA")).toMatchObject({ win: 1, tie: 1, loss: 1, total: 3 });
    expect(winStats(results, "vsA", { nonIdentical: true })).toMatchObject({
      win: 1,
      tie: 0,
      loss: 1,
      total: 2,
    });
    expect(outcomeValues(results, "vsA", { nonIdentical: true })).toEqual([1, 0]);

    const summary = renderSummary({
      label: "headline",
      date: "2026-12-07",
      models: { rewriter: "r", worker: "w", judge: "j" },
      selfGrading: false,
      results,
      allCardIds: [],
    });
    expect(summary).toContain("1 identical (auto-tie)");
    expect(summary).toContain("non-identical: 1 win / 0 tie / 1 loss");
  });
});

describe("quality additions", () => {
  it("are reported but do not fail intent", () => {
    const verdict = {
      kept: [true],
      added: [false],
      other_new_goals: [],
      quality_additions: ["add a unit test"],
    };
    const results = [makeResult({ id: "q1", intent: { B: { ok: true, verdict } } })];
    const stats = intentStats(results);
    expect(stats.bKept).toBe(1);
    expect(stats.bFailures).toEqual([]);
    expect(stats.bQualityAdditions).toEqual(["q1: add a unit test"]);

    const summary = renderSummary({
      label: "quality",
      date: "2026-12-07",
      models: { rewriter: "r", worker: "w", judge: "j" },
      selfGrading: false,
      results,
      allCardIds: [],
    });
    expect(summary).toContain("B quality additions (not failures): 1 — q1: add a unit test");
  });

  it("tells the judge to separate goals from quality additions", () => {
    const user = buildIntentUser("ORIGINAL", "REWRITTEN", [], []);
    expect(user).toContain("quality_additions");
    expect(user).toContain("new deliverables");
    expect(user).toContain("decisions made on the person's behalf");
  });
});
