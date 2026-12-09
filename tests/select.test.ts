import { describe, expect, it } from "vitest";
import { selectCards } from "../src/core/select.ts";
import type { Card, TaskType } from "../src/core/types.ts";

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

describe("selectCards", () => {
  it("orders by weight plus task-type bonus", () => {
    const cards = [
      makeCard("b.heavy", ["refactor"], 3),
      makeCard("a.light", ["refactor"], 1),
      makeCard("c.other", ["coding"], 1),
    ];
    const picked = selectCards(cards, ["refactor", "coding"]);
    expect(picked.map((card) => card.id)).toEqual(["b.heavy", "a.light", "c.other"]);
  });

  it("gives the first detected type a bigger bonus", () => {
    const cards = [makeCard("a.first", ["refactor"], 1), makeCard("b.second", ["coding"], 1)];
    const picked = selectCards(cards, ["refactor", "coding"]);
    expect(picked.map((card) => card.id)).toEqual(["a.first", "b.second"]);
  });

  it("breaks ties deterministically by id", () => {
    const cards = [makeCard("z.card", ["data"], 2), makeCard("a.card", ["data"], 2)];
    const picked = selectCards(cards, ["data"]);
    expect(picked.map((card) => card.id)).toEqual(["a.card", "z.card"]);
  });

  it("respects the max limit", () => {
    const cards = Array.from({ length: 7 }, (_, index) =>
      makeCard(`card-${index}`, ["coding"], 2),
    );
    expect(selectCards(cards, ["coding"], 3)).toHaveLength(3);
    expect(selectCards(cards, ["coding"], 0)).toHaveLength(0);
  });

  it("returns an empty array when no card matches a detected type", () => {
    const cards = [makeCard("a.research", ["research"], 3)];
    expect(selectCards(cards, ["coding"])).toEqual([]);
  });

  it("returns an empty array when there are no types beyond general", () => {
    const cards = [makeCard("a.coding", ["coding"], 3)];
    expect(selectCards(cards, ["general"])).toEqual([]);
  });

  it("works on any card with id, task_types and weight (intake cards)", () => {
    const intake = [
      { id: "intake.coding.heavy", task_types: ["coding"] as TaskType[], weight: 3 as const },
      { id: "intake.coding.light", task_types: ["coding"] as TaskType[], weight: 1 as const },
      { id: "intake.debugging.other", task_types: ["debugging"] as TaskType[], weight: 3 as const },
    ];
    const picked = selectCards(intake, ["coding"]);
    expect(picked.map((card) => card.id)).toEqual(["intake.coding.heavy", "intake.coding.light"]);
  });
});
