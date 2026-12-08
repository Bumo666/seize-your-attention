import { describe, expect, it } from "vitest";
import { elicit } from "../src/core/elicit.ts";
import type { Card, TaskType } from "../src/core/types.ts";
import type { ChatConfig, ChatFn } from "../src/core/llm.ts";

function makeCard(id: string, task_types: TaskType[], weight: 1 | 2 | 3): Card {
  return {
    id,
    title: "title",
    title_zh: "标题",
    source: { name: "test", url: "https://example.com", license: "MIT" },
    task_types,
    when: "when",
    skip_when: "skip",
    add: "add",
    add_zh: "加",
    guard: "guard",
    example: { before: "a", after: "b" },
    weight,
  };
}

const config: ChatConfig = { baseUrl: "http://model.test/v1", apiKey: "sk-test-secret", model: "test-model" };
const codingCard = makeCard("fixture.coding", ["coding"], 3);
const researchCard = makeCard("fixture.research", ["research"], 2);
const cards = [codingCard, researchCard];

const prompt = "帮我写个爬虫";

interface SeenCall {
  config: ChatConfig;
  system: string;
  user: string;
}

function fakeChat(reply: string): { chat: ChatFn; calls: SeenCall[] } {
  const calls: SeenCall[] = [];
  const chat: ChatFn = async (chatConfig, system, user) => {
    calls.push({ config: chatConfig, system, user });
    return reply;
  };
  return { chat, calls };
}

function replyWith(questions: unknown[]): string {
  return JSON.stringify({ questions });
}

describe("elicit", () => {
  it("skips trivial input without calling the model", async () => {
    const { chat, calls } = fakeChat("unused");
    const result = await elicit("你好", cards, config, { chat });

    expect(calls).toHaveLength(0);
    expect(result.skipped).toBe("trivial");
    expect(result.clear).toBe(true);
    expect(result.questions).toEqual([]);
  });

  it("parses questions, renumbers ids and keeps selected card ids", async () => {
    const { chat, calls } = fakeChat(
      replyWith([
        {
          id: "zz",
          card_id: "fixture.coding",
          question: "用什么数据库？",
          options: ["MySQL", "PostgreSQL"],
          sentence: "数据库是 {answer}。",
        },
        {
          id: "yy",
          card_id: null,
          question: "跑在什么平台？",
          options: [],
          sentence: "运行环境是 {answer}。",
        },
      ]),
    );

    const result = await elicit(prompt, cards, config, { chat });

    expect(result.clear).toBe(false);
    expect(result.error).toBeUndefined();
    expect(result.types[0]).toBe("coding");
    expect(result.selectedCards).toEqual(["fixture.coding"]);
    expect(result.questions).toEqual([
      {
        id: "q1",
        card_id: "fixture.coding",
        question: "用什么数据库？",
        options: ["MySQL", "PostgreSQL"],
        sentence: "数据库是 {answer}。",
      },
      {
        id: "q2",
        card_id: null,
        question: "跑在什么平台？",
        options: [],
        sentence: "运行环境是 {answer}。",
      },
    ]);
    expect(calls).toHaveLength(1);
    expect(calls[0]?.config).toBe(config);
    expect(calls[0]?.system).toContain("at most 3");
    expect(calls[0]?.user).toContain("fixture.coding");
    expect(calls[0]?.user).toContain(prompt);
  });

  it("tolerates fenced JSON wrapped in prose", async () => {
    const body = replyWith([
      {
        card_id: null,
        question: "规模多大？",
        options: ["小", "大"],
        sentence: "数据量是 {answer}。",
      },
    ]);
    const { chat } = fakeChat("Sure, here you go:\n```json\n" + body + "\n```\nHope that helps");

    const result = await elicit(prompt, cards, config, { chat });
    expect(result.error).toBeUndefined();
    expect(result.questions).toHaveLength(1);
    expect(result.questions[0]?.question).toBe("规模多大？");
  });

  it("returns clear with an error when the reply is broken JSON", async () => {
    const { chat } = fakeChat("I would ask about the database and the data size.");
    const result = await elicit(prompt, cards, config, { chat });

    expect(result.clear).toBe(true);
    expect(result.questions).toEqual([]);
    expect(result.error).toMatch(/not valid JSON/i);
    expect(result.selectedCards).toEqual(["fixture.coding"]);
  });

  it("reports an error when the reply is JSON but not an object or lacks questions", async () => {
    const array = fakeChat("[1, 2, 3]");
    const a = await elicit(prompt, cards, config, { chat: array.chat });
    expect(a.clear).toBe(true);
    expect(a.error).toBeDefined();

    const object = fakeChat('{"answer": "nope"}');
    const b = await elicit(prompt, cards, config, { chat: object.chat });
    expect(b.clear).toBe(true);
    expect(b.questions).toEqual([]);
    expect(b.error).toMatch(/questions/i);
  });

  it("drops invalid questions and cleans options and card ids", async () => {
    const { chat } = fakeChat(
      replyWith([
        { question: "  ", sentence: "x {answer}", options: [] },
        { question: "no placeholder", sentence: "没有占位符。", options: [] },
        { question: "twice", sentence: "{answer} 和 {answer}。", options: [] },
        "not an object",
        {
          question: "用什么数据库？",
          card_id: "ghost.card",
          options: ["A", "", 42, "B", "C", "D", "E"],
          sentence: "数据库是 {answer}。",
        },
        {
          question: "错误信息是什么？",
          card_id: "fixture.coding",
          options: "not-an-array",
          sentence: "报错是 {answer}。",
        },
      ]),
    );

    const result = await elicit(prompt, cards, config, { chat });

    expect(result.error).toBeUndefined();
    expect(result.questions).toEqual([
      {
        id: "q1",
        card_id: null,
        question: "用什么数据库？",
        options: ["A", "B", "C", "D"],
        sentence: "数据库是 {answer}。",
      },
      {
        id: "q2",
        card_id: "fixture.coding",
        question: "错误信息是什么？",
        options: [],
        sentence: "报错是 {answer}。",
      },
    ]);
  });

  it("keeps at most maxQuestions and tells the model the limit", async () => {
    const many = Array.from({ length: 4 }, (_, index) => ({
      card_id: null,
      question: `问题 ${index + 1}`,
      options: [],
      sentence: `答案是 {answer}。`,
    }));
    const { chat, calls } = fakeChat(replyWith(many));

    const result = await elicit(prompt, cards, config, { chat, maxQuestions: 2 });
    expect(result.questions.map((question) => question.id)).toEqual(["q1", "q2"]);
    expect(calls[0]?.system).toContain("at most 2");
  });

  it("uses selectOverride instead of the default card selection", async () => {
    const { chat, calls } = fakeChat(
      replyWith([{ card_id: "fixture.research", question: "文献从哪来？", options: [], sentence: "文献来自 {answer}。" }]),
    );

    const result = await elicit(prompt, cards, config, {
      chat,
      selectOverride: () => [researchCard],
    });

    expect(result.selectedCards).toEqual(["fixture.research"]);
    expect(result.types[0]).toBe("coding");
    expect(result.questions[0]?.card_id).toBe("fixture.research");
    expect(calls[0]?.user).toContain("fixture.research");
    expect(calls[0]?.user).not.toContain("fixture.coding");
  });

  it("still asks the model with no candidate cards, rejecting unknown card ids", async () => {
    const { chat, calls } = fakeChat(
      replyWith([
        { card_id: "fixture.coding", question: "规模多大？", options: ["小", "大"], sentence: "规模是 {answer}。" },
      ]),
    );

    const result = await elicit(prompt, [], config, { chat });

    expect(calls).toHaveLength(1);
    expect(calls[0]?.user).toContain("(none)");
    expect(result.selectedCards).toEqual([]);
    expect(result.questions[0]?.card_id).toBeNull();
  });

  it("shows at most `candidates` cards by default selection", async () => {
    const second = makeCard("fixture.coding-second", ["coding"], 2);
    const third = makeCard("fixture.coding-third", ["coding"], 1);
    const { chat, calls } = fakeChat(replyWith([]));

    const result = await elicit(prompt, [...cards, second, third], config, { chat, candidates: 1 });

    expect(result.selectedCards).toEqual(["fixture.coding"]);
    expect(calls[0]?.user).toContain("fixture.coding");
    expect(calls[0]?.user).not.toContain("fixture.coding-second");
    expect(result.clear).toBe(true);
    expect(result.questions).toEqual([]);
  });
});
