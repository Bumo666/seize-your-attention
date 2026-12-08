import { describe, expect, it } from "vitest";
import { rewrite } from "../src/core/rewrite.ts";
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
const codingCard = makeCard("fixture.coding-acceptance", ["coding"], 3);
const researchCard = makeCard("fixture.research-sources", ["research"], 2);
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

describe("rewrite", () => {
  it("parses a good JSON reply and keeps known card ids", async () => {
    const { chat, calls } = fakeChat(
      JSON.stringify({
        unchanged: false,
        rewritten: "帮我写个爬虫。完成前跑一个小样例并展示输出。",
        additions: [{ card_id: "fixture.coding-acceptance", text: "完成前跑一个小样例并展示输出。" }],
      }),
    );

    const result = await rewrite(prompt, cards, config, { chat });

    expect(result.unchanged).toBe(false);
    expect(result.rewritten).toBe("帮我写个爬虫。完成前跑一个小样例并展示输出。");
    expect(result.types[0]).toBe("coding");
    expect(result.selectedCards).toEqual(["fixture.coding-acceptance"]);
    expect(result.additions).toEqual([
      { card_id: "fixture.coding-acceptance", text: "完成前跑一个小样例并展示输出。" },
    ]);
    expect(result.error).toBeUndefined();
    expect(calls).toHaveLength(1);
    expect(calls[0]?.config).toBe(config);
    expect(calls[0]?.system).toContain("at most 1");
    expect(calls[0]?.user).toContain("fixture.coding-acceptance");
    expect(calls[0]?.user).toContain(prompt);
  });

  it("tolerates a ```json fence", async () => {
    const { chat } = fakeChat(
      "```json\n" +
        JSON.stringify({
          unchanged: false,
          rewritten: "帮我写个爬虫，并先跑一个小样例。",
          additions: [{ card_id: "fixture.coding-acceptance", text: "先跑一个小样例。" }],
        }) +
        "\n```",
    );

    const result = await rewrite(prompt, cards, config, { chat });
    expect(result.unchanged).toBe(false);
    expect(result.rewritten).toBe("帮我写个爬虫，并先跑一个小样例。");
    expect(result.additions).toHaveLength(1);
  });

  it("returns unchanged with an error when the reply is broken JSON", async () => {
    const { chat } = fakeChat("Sure! Here is an improved prompt: ...");
    const result = await rewrite(prompt, cards, config, { chat });

    expect(result.unchanged).toBe(true);
    expect(result.rewritten).toBe(prompt);
    expect(result.additions).toEqual([]);
    expect(result.error).toMatch(/not valid JSON/i);
    expect(result.selectedCards).toEqual(["fixture.coding-acceptance"]);
  });

  it("returns an error when the reply is JSON but not an object", async () => {
    const { chat } = fakeChat("[1, 2, 3]");
    const result = await rewrite(prompt, cards, config, { chat });
    expect(result.unchanged).toBe(true);
    expect(result.error).toBeDefined();
  });

  it("drops additions that cite a card that was not selected", async () => {
    const { chat } = fakeChat(
      JSON.stringify({
        unchanged: false,
        rewritten: "改写后的提示词。",
        additions: [
          { card_id: "fixture.coding-acceptance", text: "保留这条。" },
          { card_id: "someone.else", text: "这条应被丢弃。" },
          { card_id: "fixture.research-sources", text: "这条也没被选中。" },
        ],
      }),
    );

    const result = await rewrite(prompt, cards, config, { chat });
    expect(result.additions).toEqual([{ card_id: "fixture.coding-acceptance", text: "保留这条。" }]);
  });

  it("skips trivial input without calling the model", async () => {
    const { chat, calls } = fakeChat("unused");
    const result = await rewrite("你好", cards, config, { chat });

    expect(calls).toHaveLength(0);
    expect(result.skipped).toBe("trivial");
    expect(result.unchanged).toBe(true);
    expect(result.rewritten).toBe("你好");
    expect(result.additions).toEqual([]);
  });

  it("skips when no card matches, without calling the model", async () => {
    const { chat, calls } = fakeChat("unused");
    const result = await rewrite(prompt, [researchCard], config, { chat });

    expect(calls).toHaveLength(0);
    expect(result.skipped).toBe("no-cards");
    expect(result.selectedCards).toEqual([]);
    expect(result.types[0]).toBe("coding");
  });

  it("normalizes a model 'unchanged' reply to the original text", async () => {
    const { chat } = fakeChat(
      JSON.stringify({
        unchanged: true,
        rewritten: "whatever the model wrote",
        additions: [{ card_id: "fixture.coding-acceptance", text: "ignored" }],
      }),
    );

    const result = await rewrite(prompt, cards, config, { chat });
    expect(result.unchanged).toBe(true);
    expect(result.rewritten).toBe(prompt);
    expect(result.additions).toEqual([]);
  });

  it("limits candidates shown and cards the model may use separately", async () => {
    const extra = makeCard("fixture.coding-second", ["coding"], 2);
    const { chat, calls } = fakeChat(
      JSON.stringify({ unchanged: false, rewritten: "ok", additions: [] }),
    );

    const result = await rewrite(prompt, [...cards, extra], config, { chat, candidates: 1, maxCards: 3 });
    expect(result.selectedCards).toEqual(["fixture.coding-acceptance"]);
    // maxCards is capped by the number of candidates actually shown
    expect(calls[0]?.system).toContain("at most 1");

    const wide = fakeChat(JSON.stringify({ unchanged: false, rewritten: "ok", additions: [] }));
    await rewrite(prompt, [...cards, extra], config, { chat: wide.chat, maxCards: 1 });
    expect(wide.calls[0]?.system).toContain("at most 1");
  });

  it("extracts JSON wrapped in a sentence", async () => {
    const { chat } = fakeChat(
      'Sure, here it is: {"unchanged": false, "rewritten": "better", "additions": []} hope it helps',
    );
    const result = await rewrite(prompt, cards, config, { chat });
    expect(result.error).toBeUndefined();
    expect(result.rewritten).toBe("better");
  });
});
