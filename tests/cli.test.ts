import { describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";

const CLI = resolve("src/cli/sya.ts");
const EMPTY_INTAKE = resolve("tests/fixtures/intake-empty.json");

function runCli(args: string[], input: string): { status: number; stdout: string } {
  try {
    const stdout = execFileSync(process.execPath, [CLI, ...args], { input, encoding: "utf8" });
    return { status: 0, stdout };
  } catch (error) {
    const failure = error as { status?: number | null; stdout?: string };
    return { status: failure.status ?? 1, stdout: failure.stdout ?? "" };
  }
}

describe("CLI dry run", () => {
  it("elicit mode still works with zero intake cards", () => {
    const { status, stdout } = runCli(["--dry", "--mode", "elicit", "--intake", EMPTY_INTAKE], "帮我写个爬虫");
    expect(status).toBe(0);
    expect(stdout).toContain("Mode: elicit");
    expect(stdout).toContain("Selected cards (0)");
  });

  it("rewrite mode keeps using the work-card fixtures", () => {
    const { status, stdout } = runCli(
      ["--dry", "--mode", "rewrite", "--cards", resolve("tests/fixtures/cards")],
      "帮我写个爬虫",
    );
    expect(status).toBe(0);
    expect(stdout).toContain("Mode: rewrite");
    expect(stdout).toMatch(/Selected cards \([1-9]\d*\)/);
  });
});
