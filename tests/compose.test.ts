import { describe, expect, it } from "vitest";
import { compose } from "../src/core/compose.ts";
import type { Question } from "../src/core/types.ts";

function q(id: string, sentence: string): Question {
  return { id, card_id: null, question: "question", options: [], sentence };
}

describe("compose", () => {
  it("adds a CJK full stop and joins without a space", () => {
    const questions = [q("q1", "数据库是 {answer}。")];
    expect(compose("帮我写个爬虫", questions, { q1: "MySQL" })).toBe("帮我写个爬虫。数据库是 MySQL。");
  });

  it("adds a Latin full stop and joins with one space", () => {
    const questions = [q("q1", "Database is {answer}.")];
    expect(compose("Write a crawler", questions, { q1: "MySQL" })).toBe("Write a crawler. Database is MySQL.");
  });

  it("keeps the original's existing terminal punctuation", () => {
    const cjk = [q("q1", "数据库是 {answer}。")];
    expect(compose("帮我写个爬虫？", cjk, { q1: "MySQL" })).toBe("帮我写个爬虫？数据库是 MySQL。");
    expect(compose("帮我想想…", cjk, { q1: "MySQL" })).toBe("帮我想想…数据库是 MySQL。");

    const latin = [q("q1", "Database is {answer}.")];
    expect(compose("Write a crawler.", latin, { q1: "MySQL" })).toBe("Write a crawler. Database is MySQL.");
    expect(compose("Write a crawler?", latin, { q1: "MySQL" })).toBe("Write a crawler? Database is MySQL.");
  });

  it("skips unanswered questions and keeps question order", () => {
    const questions = [
      q("q1", "数据库是 {answer}。"),
      q("q2", "部署在 {answer}。"),
      q("q3", "要支持 {answer}。"),
    ];
    const out = compose("帮我写个爬虫", questions, { q1: "MySQL", q2: "   ", q3: "1 万并发" });
    expect(out).toBe("帮我写个爬虫。数据库是 MySQL。要支持 1 万并发。");
  });

  it("trims each answer before filling {answer}", () => {
    const questions = [q("q1", "数据库是 {answer}。")];
    expect(compose("帮我写个爬虫", questions, { q1: "  PostgreSQL  " })).toBe("帮我写个爬虫。数据库是 PostgreSQL。");
  });

  it("never touches the original text except trailing whitespace", () => {
    const questions = [q("q1", "Database is {answer}.")];
    expect(compose("  use   pandas\n\n  here ", questions, { q1: "MySQL" })).toBe(
      "  use   pandas\n\n  here. Database is MySQL.",
    );
  });

  it("leaves the original alone when every answer is empty", () => {
    const questions = [q("q1", "数据库是 {answer}。")];
    expect(compose("  keep   this  ", questions, {})).toBe("  keep   this  ");
    expect(compose("  keep   this  ", questions, { q1: "" })).toBe("  keep   this  ");
  });

  it("outputs only the answered sentences when the original is empty", () => {
    const questions = [q("q1", "数据库是 {answer}。")];
    expect(compose("", questions, { q1: "MySQL" })).toBe("数据库是 MySQL。");
  });
});

describe("compose punctuation", () => {
  it("does not double the full stop when the answer already ends with one", () => {
    const q = [{ id: "q1", card_id: null, question: "数据库？", options: [], sentence: "数据库是 {answer}。" }];
    expect(compose("写个 SQL", q, { q1: "MySQL 8。" })).toBe("写个 SQL。数据库是 MySQL 8。");
    const en = [{ id: "q1", card_id: null, question: "DB?", options: [], sentence: "The database is {answer}." }];
    expect(compose("write sql", en, { q1: "Postgres." })).toBe("write sql. The database is Postgres.");
    const mid = [{ id: "q1", card_id: null, question: "x", options: [], sentence: "{answer} 是数据库" }];
    expect(compose("写个 SQL", mid, { q1: "MySQL。" })).toBe("写个 SQL。MySQL。 是数据库");
  });
});
