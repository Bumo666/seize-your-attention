import { describe, expect, it } from "vitest";
import {
  buildJudgeUser,
  buildOracle,
  buildPersonUser,
  cardQuestionUsage,
  gapClosed,
  judgeAgreement,
  parseElicitArgs,
  parsePersonAnswer,
  questionStats,
  renderSummary,
  resolveElicitModels,
} from "../scripts/eval-elicit-lib.ts";
import type {
  ComparisonResult,
  ElicitPromptResult,
  ElicitSummaryInput,
  QuestionRecord,
} from "../scripts/eval-elicit-lib.ts";
import type { PairOutcome } from "../scripts/eval-lib.ts";

function makeResult(overrides: Partial<ElicitPromptResult> & { id: string }): ElicitPromptResult {
  const base: ElicitPromptResult = {
    id: overrides.id,
    type: "coding",
    lang: "en",
    trivial: false,
    prompt: "p",
    hidden: [],
    key: [],
    variants: { A: "p" },
    errors: [],
  };
  return { ...base, ...overrides };
}

function question(id: string, fact: number | null, answered = true, card_id: string | null = null): QuestionRecord {
  return {
    id,
    question: `question ${id}`,
    card_id,
    answered,
    answer: answered ? "answer" : null,
    fact,
  };
}

function comparison(first: PairOutcome, second: PairOutcome): ComparisonResult {
  return { identical: false, judges: [{ outcome: first }, { outcome: second }] };
}

describe("buildOracle", () => {
  it("appends every hidden fact as a sentence in Chinese", () => {
    const oracle = buildOracle("帮我做个图", ["大多是手机拍的 JPG", "原图必须保留。"]);
    expect(oracle).toBe("帮我做个图。大多是手机拍的 JPG。原图必须保留。");
  });

  it("appends facts as sentences in English and keeps existing punctuation", () => {
    expect(buildOracle("write a script", ["it runs on Windows", "only JPG files"])).toBe(
      "write a script. it runs on Windows. only JPG files.",
    );
    expect(buildOracle("Do it!", ["fast"])).toBe("Do it! fast.");
  });

  it("returns the original (normalised) when there are no facts", () => {
    expect(buildOracle("hello world", [])).toBe("hello world.");
    expect(buildOracle("已经清楚。", [])).toBe("已经清楚。");
  });
});

describe("parsePersonAnswer", () => {
  it("parses a plain reply with an answer and fact index", () => {
    expect(parsePersonAnswer('{"answer":"MySQL","fact":1}')).toEqual({ answer: "MySQL", fact: 1 });
  });

  it("tolerates a code fence and surrounding prose", () => {
    expect(parsePersonAnswer('Sure:\n```json\n{"answer":"A","fact":0}\n```\ndone')).toEqual({
      answer: "A",
      fact: 0,
    });
  });

  it("treats null or blank answers as unanswered and drops the fact", () => {
    expect(parsePersonAnswer('{"answer":null,"fact":2}')).toEqual({ answer: null, fact: null });
    expect(parsePersonAnswer('{"answer":"   ","fact":1}')).toEqual({ answer: null, fact: null });
  });

  it("ignores an invalid fact index", () => {
    expect(parsePersonAnswer('{"answer":"x","fact":-1}')).toEqual({ answer: "x", fact: null });
    expect(parsePersonAnswer('{"answer":"x","fact":"0"}')).toEqual({ answer: "x", fact: null });
    expect(parsePersonAnswer('{"answer":"x"}')).toEqual({ answer: "x", fact: null });
  });

  it("rejects a non-string, non-null answer", () => {
    expect(() => parsePersonAnswer('{"answer":42}')).toThrow(/string or null/);
    expect(() => parsePersonAnswer("not json")).toThrow();
  });
});

describe("questionStats (answerable + key-fact hit rates)", () => {
  const results = [
    makeResult({
      id: "r1",
      key: [0, 2],
      questions: { B: [question("q1", 0), question("q2", 1), question("q3", null, false)] },
    }),
    makeResult({ id: "r2", key: [1], questions: { B: [question("q1", 1)] } }),
    makeResult({ id: "trivial", trivial: true, trivialCheck: { questions: 0, zero: true } }),
  ];

  it("computes mean, 0/1/2/3 distribution and answerable rate", () => {
    const stats = questionStats(results, "B");
    expect(stats.prompts).toBe(2);
    expect(stats.questions).toBe(4);
    expect(stats.mean).toBe(2);
    expect(stats.distribution).toEqual([0, 1, 0, 1]);
    expect(stats.asked).toBe(4);
    expect(stats.answered).toBe(3);
    expect(stats.answerableRate).toBeCloseTo(0.75);
  });

  it("counts questions that retrieved a key fact over all key facts", () => {
    const stats = questionStats(results, "B");
    expect(stats.keyHits).toBe(2);
    expect(stats.keyFacts).toBe(3);
    expect(stats.keyFactHitRate).toBeCloseTo(2 / 3);
  });

  it("ignores variants that were not asked", () => {
    const stats = questionStats(results, "C");
    expect(stats.prompts).toBe(0);
    expect(stats.answerableRate).toBe(0);
  });
});

describe("cardQuestionUsage", () => {
  it("counts questions with a card id and ranks the top cards", () => {
    const results = [
      makeResult({
        id: "r1",
        questions: {
          B: [question("q1", 0, true, "card.a"), question("q2", 1, true, "card.a"), question("q3", 2, false, null)],
        },
      }),
      makeResult({ id: "r2", questions: { B: [question("q1", 0, true, "card.b")] } }),
    ];
    const usage = cardQuestionUsage(results, "B");
    expect(usage.totalQuestions).toBe(4);
    expect(usage.withCard).toBe(3);
    expect(usage.mostUsed).toEqual([
      { id: "card.a", count: 2 },
      { id: "card.b", count: 1 },
    ]);
  });
});

describe("gapClosed", () => {
  it("divides B's gain over 0.5 by O's gain over 0.5", () => {
    const gap = gapClosed(0.7, 0.9);
    expect(gap.value).toBeCloseTo(0.5);
    expect(gap.denominator).toBeCloseTo(0.4);
    expect(gap.note).toBe("");
    expect(gapClosed(1, 1).value).toBeCloseTo(1);
    // (0.3 - 0.5) / (0.6 - 0.5) = -2
    expect(gapClosed(0.3, 0.6).value).toBeCloseTo(-2);
  });

  it("refuses to divide when the denominator is too small or negative", () => {
    const flat = gapClosed(0.6, 0.55);
    expect(flat.value).toBeUndefined();
    expect(flat.note).toMatch(/≤ 0\.05/);
    const negative = gapClosed(0.6, 0.4);
    expect(negative.value).toBeUndefined();
    expect(negative.note).toMatch(/≤ 0\.05/);
  });
});

describe("judgeAgreement", () => {
  it("counts prompts where both judges give the same outcome", () => {
    const results = [
      makeResult({ id: "r1", comparisons: { vsA: comparison("win", "win") } }),
      makeResult({ id: "r2", comparisons: { vsA: comparison("loss", "win") } }),
      makeResult({ id: "r3", comparisons: { vsA: { identical: false, judges: [{ outcome: "win" }, {}] } } }),
      makeResult({ id: "r4" }),
      makeResult({ id: "r5", comparisons: { vsA: comparison("tie", "tie") } }),
    ];
    const agreement = judgeAgreement(results, "vsA");
    expect(agreement.total).toBe(3);
    expect(agreement.agree).toBe(2);
    expect(agreement.rate).toBeCloseTo(2 / 3);
    expect(agreement.ids).toEqual(["r1", "r5"]);
  });

  it("returns a zero total when no prompt was judged by both", () => {
    expect(judgeAgreement([], "vsO")).toEqual({ agree: 0, total: 0, rate: 0, ids: [] });
  });
});

describe("parseElicitArgs", () => {
  it("fills in defaults", () => {
    expect(parseElicitArgs(["--label", "smoke"])).toEqual({
      help: false,
      label: "smoke",
      set: "dev",
      concurrency: 4,
      ids: undefined,
      resume: undefined,
      noAblation: false,
    });
  });

  it("parses every option", () => {
    expect(
      parseElicitArgs([
        "--label",
        " full ",
        "--set",
        "holdout",
        "--concurrency",
        "2",
        "--ids",
        "a, b ,c",
        "--resume",
        "eval/runs/old",
        "--no-ablation",
      ]),
    ).toEqual({
      help: false,
      label: "full",
      set: "holdout",
      concurrency: 2,
      ids: ["a", "b", "c"],
      resume: "eval/runs/old",
      noAblation: true,
    });
  });

  it("allows --help without a label and rejects bad input", () => {
    expect(parseElicitArgs(["--help"]).help).toBe(true);
    expect(() => parseElicitArgs([])).toThrow(/--label is required/);
    expect(() => parseElicitArgs(["--label", "x", "--concurrency", "0"])).toThrow(/positive integer/);
    expect(() => parseElicitArgs(["--label", "x", "--set", "test"])).toThrow(/dev, holdout, all/);
    expect(() => parseElicitArgs(["--label", "x", "--nope"])).toThrow(/unknown option/);
  });
});

describe("resolveElicitModels", () => {
  const base = { SYA_BASE_URL: "http://elicitor/v1", SYA_API_KEY: "k", SYA_MODEL: "elicitor-model" };

  it("falls worker, person, judge 1 and judge 2 back to the elicitor", () => {
    const models = resolveElicitModels(base);
    expect(models.elicitor).toEqual({ baseUrl: "http://elicitor/v1", apiKey: "k", model: "elicitor-model" });
    expect(models.worker).toEqual(models.elicitor);
    expect(models.simPerson).toEqual(models.worker);
    expect(models.judges[0]).toEqual(models.worker);
    expect(models.judges[1]).toEqual(models.judges[0]);
    expect(models.judge2Configured).toBe(false);
  });

  it("uses SYA_WORKER_* and SYA_JUDGE_* when set", () => {
    const models = resolveElicitModels({
      ...base,
      SYA_WORKER_MODEL: "worker-model",
      SYA_WORKER_REASONING_EFFORT: "low",
      SYA_JUDGE_MODEL: "judge-model",
      SYA_JUDGE_BASE_URL: "http://judge/v1",
    });
    expect(models.worker.model).toBe("worker-model");
    expect(models.worker.baseUrl).toBe("http://elicitor/v1");
    expect(models.worker.reasoningEffort).toBe("low");
    expect(models.judges[0]).toEqual(models.worker);
    expect(models.judges[1].model).toBe("judge-model");
    expect(models.judges[1].baseUrl).toBe("http://judge/v1");
    expect(models.judges[1].apiKey).toBe("k");
    expect(models.judge2Configured).toBe(true);
  });

  it("reports missing variables", () => {
    expect(() => resolveElicitModels({})).toThrow(/missing env var/);
    expect(() => resolveElicitModels({ SYA_BASE_URL: "http://x", SYA_API_KEY: "", SYA_MODEL: "m" })).toThrow(
      /SYA_API_KEY/,
    );
  });
});

describe("prompt builders mention the real situation", () => {
  it("shows hidden facts to the simulated person and the judge", () => {
    const person = buildPersonUser("original", ["fact one", "fact two"], "which db?", ["MySQL", "Postgres"]);
    expect(person).toContain("original");
    expect(person).toContain("[0] fact one");
    expect(person).toContain("which db?");
    expect(person).toContain("- MySQL");

    const judge = buildJudgeUser("original", ["fact one"], "answer one", "answer two");
    expect(judge).toContain("original");
    expect(judge).toContain("- fact one");
    expect(judge).toContain("answer one");
    expect(judge).toContain("answer two");
  });
});

describe("renderSummary", () => {
  function input(results: ElicitPromptResult[]): ElicitSummaryInput {
    return {
      label: "demo",
      date: "2026-12-07",
      set: "dev",
      models: {
        elicitor: "elicitor-model",
        worker: "worker-model",
        simPerson: "worker-model",
        judges: ["worker-model", "judge-model"],
        judge2Configured: true,
      },
      reasoningEffort: { elicitor: "low" },
      results,
      ablation: true,
    };
  }

  it("renders per-judge comparisons, gap closed, question rates and cost", () => {
    const results = [
      makeResult({
        id: "real-1",
        hidden: ["f"],
        key: [0],
        variants: { A: "p", B: "p.", C: "p..", D: "p...", O: "p. f." },
        questions: { B: [question("q1", 0, true, "card.a")], C: [], D: [] },
        elicit: { B: { clear: false, questions: 1, selectedCards: ["card.a"], types: ["coding"], latencyMs: 120 } },
        comparisons: {
          vsA: comparison("win", "win"),
          vsC: comparison("loss", "win"),
          vsD: comparison("win", "loss"),
          vsO: comparison("win", "win"),
        },
      }),
      makeResult({ id: "trivial-1", trivial: true, trivialCheck: { questions: 0, zero: true } }),
    ];

    const summary = renderSummary(input(results));

    expect(summary).toContain("# Eval run (v3 elicit): demo");
    expect(summary).toContain("Elicitor model: elicitor-model");
    expect(summary).toContain("Judge 1 (worker): worker-model");
    expect(summary).toContain("Judge 2: judge-model");
    expect(summary).toContain("self-grading");
    expect(summary).toContain("## Answer win rate — judge 1 (worker-model)");
    expect(summary).toContain("## Answer win rate — judge 2 (judge-model)");
    expect(summary).toContain("| B vs A | 1/0/0 |");
    expect(summary).toContain("| D vs B | 1/0/0 |");
    expect(summary).toContain("| O vs A | 1/0/0 |");
    expect(summary).toContain("Non-identical pairs only:");
    expect(summary).toContain("Agreement with judge 2");
    expect(summary).toContain("Gap closed (B vs A, non-identical): 100.0%");
    expect(summary).toContain("## Questions per prompt");
    expect(summary).toContain("| B | 1.00 | 0 | 1 | 0 | 0 |");
    expect(summary).toContain("1 / 1 with zero questions");
    expect(summary).toContain("median 120 ms");
    expect(summary).toContain("1 of 1 questions carry a card id.");
    expect(summary).toContain("| card.a | 1 |");
  });

  it("notes a fallback judge and the denominator guard", () => {
    const results = [
      makeResult({
        id: "real-1",
        variants: { A: "p", B: "p.", C: "p..", O: "p. f." },
        questions: { B: [] },
        comparisons: {
          vsA: comparison("win", "win"),
          vsC: comparison("win", "win"),
          vsO: comparison("tie", "tie"),
        },
      }),
    ];
    const summary = renderSummary({
      ...input(results),
      ablation: false,
      models: { ...input(results).models, judges: ["worker-model", "worker-model"], judge2Configured: false },
    });
    expect(summary).toContain("Judge 2 is the same model as judge 1");
    expect(summary).toContain("n/a — not computed: (O vs A win rate − 0.5) ≤ 0.05");
    expect(summary).not.toContain("| D vs B |");
  });
});

describe("person answer clean-up", () => {
  it("strips a copied list marker but keeps version numbers", () => {
    expect(parsePersonAnswer('{"answer": "4. 遍历时删除元素", "fact": 1}').answer).toBe("遍历时删除元素");
    expect(parsePersonAnswer('{"answer": "- MySQL", "fact": 0}').answer).toBe("MySQL");
    expect(parsePersonAnswer('{"answer": "3.11", "fact": 0}').answer).toBe("3.11");
  });
});

describe("noise-floor sampling", () => {
  it("a salted call gets its own cache key; unsalted keys are unchanged", async () => {
    const { callKey } = await import("../scripts/eval-lib.ts");
    const base = { config: { baseUrl: "http://x", apiKey: "k", model: "m" }, system: "s", user: "u" };
    expect(callKey({ ...base, salt: "resample-1" })).not.toBe(callKey(base));
    expect(callKey({ ...base, salt: undefined })).toBe(callKey(base));
  });
});
