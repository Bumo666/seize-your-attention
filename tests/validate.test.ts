import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { parse } from "yaml";
import { loadCardsFromDir, loadIntakeFromDir, validateCard, validateIntakeCard } from "../scripts/build-cards.ts";

const FIXTURES = resolve("tests/fixtures");

function fixture(relativePath: string): unknown {
  return parse(readFileSync(join(FIXTURES, relativePath), "utf8"));
}

function errorsOf(relativePath: string, fileBase: string): string[] {
  const result = validateCard(fileBase, fixture(relativePath));
  return result.ok ? [] : result.errors;
}

describe("validateCard", () => {
  it("accepts a complete card", () => {
    const result = validateCard("fixture.coding-acceptance", fixture("cards/fixture.coding-acceptance.yaml"));
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.card.id).toBe("fixture.coding-acceptance");
      expect(result.card.task_types).toEqual(["coding"]);
      expect(result.card.weight).toBe(3);
      expect(result.card.source.license).toBe("MIT");
    }
  });

  it("rejects a missing field", () => {
    const errors = errorsOf("invalid/fixture.missing-weight.yaml", "fixture.missing-weight");
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain("weight");
  });

  it("rejects a weight outside 1-3", () => {
    const errors = errorsOf("invalid/fixture.bad-weight.yaml", "fixture.bad-weight");
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain("weight");
  });

  it("rejects an unknown task type", () => {
    const errors = errorsOf("invalid/fixture.bad-task-type.yaml", "fixture.bad-task-type");
    expect(errors.join(" ")).toContain("frontend");
  });

  it("rejects an unknown license", () => {
    const errors = errorsOf("invalid/fixture.bad-license.yaml", "fixture.bad-license");
    expect(errors.join(" ")).toContain("license");
  });

  it("rejects a malformed example", () => {
    const errors = errorsOf("invalid/fixture.bad-example.yaml", "fixture.bad-example");
    expect(errors.join(" ")).toContain("example");
  });

  it("rejects an id that does not match the file name", () => {
    const errors = errorsOf("invalid/fixture.id-mismatch.yaml", "fixture.id-mismatch");
    expect(errors.some((error) => error.includes("file name"))).toBe(true);
  });

  it("rejects non-mapping input", () => {
    const result = validateCard("fixture.nope", ["not", "a", "card"]);
    expect(result.ok).toBe(false);
  });
});

describe("loadCardsFromDir", () => {
  it("loads valid fixtures, sorted by id, with no errors", () => {
    const { cards, errors } = loadCardsFromDir(join(FIXTURES, "cards"));
    expect(errors).toEqual([]);
    expect(cards.length).toBeGreaterThanOrEqual(6);
    const ids = cards.map((card) => card.id);
    expect(ids).toEqual([...ids].sort());
  });

  it("reports every invalid file and returns no cards", () => {
    const { cards, errors } = loadCardsFromDir(join(FIXTURES, "invalid"));
    expect(cards).toEqual([]);
    expect(errors.length).toBeGreaterThanOrEqual(6);
    expect(errors.every((error) => error.file.includes("invalid"))).toBe(true);
    expect(errors.every((error) => error.reason.length > 0)).toBe(true);
  });

  it("reports duplicate ids across files", () => {
    const { errors } = loadCardsFromDir(join(FIXTURES, "duplicate-cards"));
    expect(errors.some((error) => error.reason.includes("duplicate"))).toBe(true);
  });

  it("reports a missing directory", () => {
    const { errors } = loadCardsFromDir(join(FIXTURES, "does-not-exist"));
    expect(errors).toHaveLength(1);
  });

  it("never picks up cards under an intake/ folder", () => {
    const { cards, errors } = loadCardsFromDir(join(FIXTURES, "cards-with-intake"));
    expect(errors).toEqual([]);
    expect(cards.map((card) => card.id)).toEqual(["fixture.coding-acceptance"]);
  });
});

describe("validateIntakeCard", () => {
  function intakeFixture(relativePath: string): unknown {
    return fixture(relativePath);
  }

  it("accepts a complete intake card", () => {
    const result = validateIntakeCard(
      "debugging.moment-of-failure",
      intakeFixture("intake/debugging.moment-of-failure.yaml"),
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.card.id).toBe("intake.debugging.moment-of-failure");
      expect(result.card.task_types).toEqual(["debugging"]);
      expect(result.card.source.license).toBe("MIT");
      expect(result.card.ask_zh).toContain("出错那一刻");
    }
  });

  it("accepts the original license and several task types", () => {
    const result = validateIntakeCard("coding.current-shape", intakeFixture("intake/coding.current-shape.yaml"));
    expect(result.ok).toBe(true);
  });

  it("rejects an id without the intake prefix / file-name match", () => {
    const result = validateIntakeCard("coding.bad-id", fixture("intake-invalid/coding.bad-id.yaml"));
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.some((error) => error.includes("intake.<task_type>.<kebab-name>"))).toBe(true);
      expect(result.errors.some((error) => error.includes("file name"))).toBe(true);
    }
  });

  it("rejects an unknown license", () => {
    const result = validateIntakeCard("coding.bad-license", fixture("intake-invalid/coding.bad-license.yaml"));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.join(" ")).toContain("license");
  });

  it("rejects a card with no ask_zh", () => {
    const result = validateIntakeCard(
      "coding.missing-ask-zh",
      fixture("intake-invalid/coding.missing-ask-zh.yaml"),
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.join(" ")).toContain("ask_zh");
  });
});

describe("loadIntakeFromDir", () => {
  it("loads valid intake fixtures, sorted by id, with no errors", () => {
    const { cards, errors } = loadIntakeFromDir(join(FIXTURES, "intake"));
    expect(errors).toEqual([]);
    expect(cards.map((card) => card.id)).toEqual([
      "intake.coding.current-shape",
      "intake.debugging.moment-of-failure",
    ]);
  });

  it("reports every invalid intake file and returns no cards", () => {
    const { cards, errors } = loadIntakeFromDir(join(FIXTURES, "intake-invalid"));
    expect(cards).toEqual([]);
    expect(errors.length).toBeGreaterThanOrEqual(3);
    expect(errors.every((error) => error.reason.length > 0)).toBe(true);
  });

  it("returns an empty list for a directory without cards", () => {
    const { cards, errors } = loadIntakeFromDir(join(FIXTURES, "does-not-exist"));
    expect(cards).toEqual([]);
    expect(errors).toHaveLength(1);
  });
});
