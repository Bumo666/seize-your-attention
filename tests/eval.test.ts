import { describe, expect, it } from "vitest";
import {
  BASELINE_SYSTEM,
  WORKER_SYSTEM,
  buildIntentUser,
  buildPairUser,
  cardUsage,
  combineOrders,
  countOutcomes,
  extractJsonValue,
  intentKept,
  intentStats,
  lengthRatioStats,
  meanCardsUsed,
  median,
  p90,
  parseEvalArgs,
  parseIntentReply,
  parsePairReply,
  renderSummary,
  resolveModelConfigs,
  rewriteLatencyStats,
  trivialStats,
  winByType,
  winStats,
} from "../scripts/eval-lib.ts";
import type { PairResult, PromptResult } from "../scripts/eval-lib.ts";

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
    ]);
    expect(args).toEqual({
      help: false,
      label: "full",
      limit: 5,
      concurrency: 2,
      ids: ["a", "b", "c"],
      resume: "eval/runs/old",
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
      '{"kept":[true,false],"added":[false,true],"other_new_goals":["do more"]}',
      2,
      2,
    );
    expect(verdict).toEqual({
      kept: [true, false],
      added: [false, true],
      other_new_goals: ["do more"],
    });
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
    expect(intentKept({ kept: [true], added: [false], other_new_goals: [] })).toBe(true);
    expect(intentKept({ kept: [false], added: [false], other_new_goals: [] })).toBe(false);
    expect(intentKept({ kept: [true], added: [true], other_new_goals: [] })).toBe(false);
    expect(intentKept({ kept: [true], added: [false], other_new_goals: ["x"] })).toBe(false);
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
    const kept = { kept: [true], added: [false], other_new_goals: [] };
    const failed = { kept: [false], added: [false], other_new_goals: [] };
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
      cChecked: 1,
      cKept: 0,
      cFailures: ["ok-b-fail-c"],
      cErrors: [],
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
      "Improve this prompt so an AI assistant gives a better result. Keep the person's goal and every detail. Same language. Reply with the improved prompt only.",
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
          B: { ok: true, verdict: { kept: [true], added: [false], other_new_goals: [] } },
          C: { ok: true, verdict: { kept: [false], added: [false], other_new_goals: [] } },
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
});
