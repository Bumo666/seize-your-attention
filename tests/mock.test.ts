import { afterEach, describe, expect, it, vi } from "vitest";
import { mockElicit, mockRewrite, MOCK_SENTENCE_EN, MOCK_SENTENCE_ZH } from "../extension/src/mock.ts";
import { sanitizeSettings } from "../extension/src/settings.ts";
import type { Card, IntakeCard, TaskType } from "../src/core/types.ts";

function makeIntake(
  id: string,
  task_types: TaskType[],
  weight: 1 | 2 | 3,
  ask = "What is the fact?",
  ask_zh = "事实是什么？",
): IntakeCard {
  return {
    id,
    title: "title",
    title_zh: "标题",
    source: { name: "test", url: "https://example.com", license: "original" },
    task_types,
    ask,
    ask_zh,
    why: "It changes the answer.",
    skip_when: "Never.",
    weight,
  };
}

function makeWork(
  id: string,
  task_types: TaskType[],
  weight: 1 | 2 | 3,
  add = "List every caller first.",
  add_zh = "先列出所有调用方",
): Card {
  return {
    id,
    title: "title",
    title_zh: "标题",
    source: { name: "test", url: "https://example.com", license: "original" },
    task_types,
    when: "when",
    skip_when: "skip",
    add,
    add_zh,
    guard: "guard",
    example: { before: "a", after: "b" },
    weight,
  };
}

describe("mockElicit", () => {
  it("turns the top 2 Chinese intake cards into questions", () => {
    const cards = [
      makeIntake("intake.coding.a", ["coding"], 3, "Q A", "问题甲？"),
      makeIntake("intake.coding.b", ["coding"], 2, "Q B", "问题乙？"),
      makeIntake("intake.coding.c", ["coding"], 1, "Q C", "问题丙？"),
    ];

    const result = mockElicit("帮我写个爬虫", cards);

    expect(result.clear).toBe(false);
    expect(result.skipped).toBeUndefined();
    expect(result.selectedCards).toEqual(["intake.coding.a", "intake.coding.b"]);
    expect(result.questions).toEqual([
      { id: "q1", card_id: "intake.coding.a", question: "问题甲？", options: [], sentence: MOCK_SENTENCE_ZH },
      { id: "q2", card_id: "intake.coding.b", question: "问题乙？", options: [], sentence: MOCK_SENTENCE_ZH },
    ]);
  });

  it("uses the English ask and sentence for an English prompt", () => {
    const cards = [
      makeIntake("intake.coding.a", ["coding"], 3, "What is one real input?", "现在一条输入长什么样？"),
    ];

    const result = mockElicit("please write a python script to compress images", cards);

    expect(result.questions).toHaveLength(1);
    expect(result.questions[0]?.question).toBe("What is one real input?");
    expect(result.questions[0]?.sentence).toBe(MOCK_SENTENCE_EN);
    expect(result.questions[0]?.card_id).toBe("intake.coding.a");
  });

  it("treats small talk as already clear without asking", () => {
    const cards = [makeIntake("intake.coding.a", ["coding"], 3)];
    const result = mockElicit("你好", cards);

    expect(result.clear).toBe(true);
    expect(result.skipped).toBe("trivial");
    expect(result.questions).toEqual([]);
    expect(result.selectedCards).toEqual([]);
  });

  it("is clear when no card matches the detected type", () => {
    const result = mockElicit("帮我写个爬虫", [makeIntake("intake.writing.a", ["writing"], 3)]);
    expect(result.clear).toBe(true);
    expect(result.questions).toEqual([]);
  });
});

describe("mockRewrite", () => {
  it("appends the top 2 Chinese work cards as additions with their ids", () => {
    const cards = [
      makeWork("sharpen.a", ["refactor"], 3, "Keep the API stable.", "保持接口兼容"),
      makeWork("sharpen.b", ["refactor"], 2, "Add tests first.", "先补测试"),
      makeWork("sharpen.c", ["refactor"], 1, "Unused.", "不会用到"),
    ];

    const result = mockRewrite("帮我重构这个项目", cards);

    expect(result.unchanged).toBe(false);
    expect(result.skipped).toBeUndefined();
    expect(result.selectedCards).toEqual(["sharpen.a", "sharpen.b"]);
    expect(result.additions).toEqual([
      { card_id: "sharpen.a", text: "保持接口兼容" },
      { card_id: "sharpen.b", text: "先补测试" },
    ]);
    expect(result.rewritten).toBe("帮我重构这个项目。保持接口兼容先补测试");
  });

  it("appends the English add for an English prompt", () => {
    const cards = [makeWork("sharpen.a", ["refactor"], 3, "List every caller first.", "先列出所有调用方")];
    const result = mockRewrite("please refactor the parser", cards);

    expect(result.additions).toEqual([{ card_id: "sharpen.a", text: "List every caller first." }]);
    expect(result.rewritten).toBe("please refactor the parser. List every caller first.");
  });

  it("leaves trivial input unchanged", () => {
    const result = mockRewrite("谢谢", [makeWork("sharpen.a", ["refactor"], 3)]);
    expect(result.unchanged).toBe(true);
    expect(result.skipped).toBe("trivial");
    expect(result.additions).toEqual([]);
  });

  it("leaves the text unchanged when no card matches", () => {
    const result = mockRewrite("帮我重构这个项目", [makeWork("sharpen.a", ["writing"], 3)]);
    expect(result.unchanged).toBe(true);
    expect(result.skipped).toBe("no-cards");
    expect(result.rewritten).toBe("帮我重构这个项目");
  });
});

describe("mock makes no network request", () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it("never calls fetch in either mode", () => {
    const fetchSpy = vi.fn(() => Promise.reject(new Error("network disabled in this test")));
    globalThis.fetch = fetchSpy as unknown as typeof fetch;

    const intake = [makeIntake("intake.coding.a", ["coding"], 3)];
    const work = [makeWork("sharpen.a", ["refactor"], 3)];

    mockElicit("帮我写个爬虫", intake);
    mockRewrite("帮我重构这个项目", work);

    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

describe("mock setting", () => {
  it("is off by default and only trusts a real boolean", () => {
    expect(sanitizeSettings({}).mock).toBe(false);
    expect(sanitizeSettings({ mock: true }).mock).toBe(true);
    expect(sanitizeSettings({ mock: false }).mock).toBe(false);
    expect(sanitizeSettings({ mock: "yes" }).mock).toBe(false);
  });
});

describe("privacy line in mock mode", () => {
  it("says nothing is sent instead of naming a host", async () => {
    const { privacyLine } = await import("../extension/src/panelText.ts");
    expect(privacyLine("api.example.com", "zh", true)).toBe("模拟模式：不发送任何内容");
    expect(privacyLine("api.example.com", "en", true)).toBe("Mock mode: nothing is sent");
    expect(privacyLine("api.example.com", "zh")).toBe("只发送到 api.example.com");
  });
});
