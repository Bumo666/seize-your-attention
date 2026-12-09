import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  appendedSuffix,
  findEditableRoot,
  isSensitiveAutocomplete,
  isSensitiveTarget,
  kindOf,
} from "../extension/src/editable.ts";
import { buildChatConfig, DEFAULT_TIMEOUT_MS } from "../extension/src/chatConfig.ts";
import { isReadPayload, readPayloadFor } from "../extension/src/readPayload.ts";
import { DEFAULT_SETTINGS, sanitizeSettings } from "../extension/src/settings.ts";
import type { Settings } from "../extension/src/settings.ts";

interface FakeNode {
  tagName: string;
  type?: string;
  autocomplete?: string | null;
  isContentEditable?: boolean;
  parentElement: FakeNode | null;
}

function fakeNode(
  tagName: string,
  parent: FakeNode | null = null,
  extra: Partial<FakeNode> = {},
): FakeNode {
  return { tagName, parentElement: parent, ...extra };
}

describe("H1 sensitive fields are never targets", () => {
  it("refuses password, email, tel, url, number and hidden inputs", () => {
    for (const type of ["password", "email", "tel", "url", "number", "hidden"]) {
      expect(kindOf(fakeNode("INPUT", null, { type })), type).toBeNull();
    }
  });

  it("still accepts plain text and search inputs and textareas", () => {
    expect(kindOf(fakeNode("INPUT", null, { type: "text" }))).toBe("input");
    expect(kindOf(fakeNode("INPUT", null, { type: "search" }))).toBe("input");
    expect(kindOf(fakeNode("TEXTAREA"))).toBe("textarea");
  });

  it("refuses fields marked by autocomplete, whatever the type claims", () => {
    expect(isSensitiveAutocomplete("current-password")).toBe(true);
    expect(isSensitiveAutocomplete("new-password")).toBe(true);
    expect(isSensitiveAutocomplete("one-time-code")).toBe(true);
    expect(isSensitiveAutocomplete("CC-number")).toBe(true);
    expect(isSensitiveAutocomplete("off")).toBe(false);
    expect(isSensitiveAutocomplete("name")).toBe(false);
    expect(isSensitiveAutocomplete(null)).toBe(false);

    expect(kindOf(fakeNode("INPUT", null, { type: "text", autocomplete: "current-password" }))).toBeNull();
    expect(kindOf(fakeNode("TEXTAREA", null, { autocomplete: "cc-number" }))).toBeNull();
    expect(kindOf(fakeNode("INPUT", null, { type: "text", autocomplete: "name" }))).toBe("input");
  });

  it("climbs to a password input from anything inside it", () => {
    const form = fakeNode("FORM");
    const password = fakeNode("INPUT", form, { type: "password" });
    expect(isSensitiveTarget(password)).toBe(true);
    expect(isSensitiveTarget(fakeNode("FORM"))).toBe(false);
    expect(findEditableRoot(password)).toBeNull();
  });

  it("never remembers a sensitive field as an editable root", () => {
    const card = fakeNode("INPUT", null, { type: "text", autocomplete: "cc-number" });
    expect(findEditableRoot(card)).toBeNull();
  });
});

describe("H2 appended suffix keeps the original untouched", () => {
  it("returns the added Chinese sentences after the original", () => {
    expect(appendedSuffix("帮我写个爬虫。数据库是 MySQL。", "帮我写个爬虫")).toBe("。数据库是 MySQL。");
  });

  it("keeps the joining space in English", () => {
    expect(appendedSuffix("fix it. Note: ok.", "fix it")).toBe(". Note: ok.");
  });

  it("returns an empty suffix when nothing was answered", () => {
    expect(appendedSuffix("帮我写个爬虫", "帮我写个爬虫")).toBe("");
    expect(appendedSuffix("帮我写个爬虫", "帮我写个爬虫  ")).toBe("");
  });

  it("refuses when the composed text does not extend the original", () => {
    expect(appendedSuffix("something else", "帮我写个爬虫")).toBeNull();
  });
});

describe("M3 one request builder for the test and the real call", () => {
  const settings = {
    baseUrl: "https://api.example.com/v1",
    apiKey: "sk-secret",
    model: "model-x",
    reasoningEffort: "low" as const,
  };

  it("sends the reasoning effort when one is chosen", () => {
    const config = buildChatConfig(settings);
    expect(config).toEqual({
      baseUrl: "https://api.example.com/v1",
      apiKey: "sk-secret",
      model: "model-x",
      timeoutMs: DEFAULT_TIMEOUT_MS,
      reasoningEffort: "low",
    });
  });

  it("omits reasoning_effort for auto", () => {
    const config = buildChatConfig({ ...settings, reasoningEffort: "auto" });
    expect("reasoningEffort" in config).toBe(false);
  });

  it("only varies the timeout between contexts", () => {
    const real = buildChatConfig(settings);
    const test = buildChatConfig(settings, 15000);
    expect({ ...test, timeoutMs: real.timeoutMs }).toEqual(real);
  });
});

describe("M6 the key never leaves the trusted contexts", () => {
  function fullSettings(): Settings {
    return {
      baseUrl: "https://api.example.com/v1",
      apiKey: "sk-very-secret",
      model: "model-x",
      maxCards: 3,
      reasoningEffort: "auto",
      mode: "ask",
      mock: false,
    };
  }

  it("builds a read payload without the key", () => {
    const payload = readPayloadFor(fullSettings());
    expect(payload).toEqual({ mode: "ask", apiHost: "api.example.com", mock: false });
    expect(JSON.stringify(payload)).not.toContain("sk-very-secret");
    expect(JSON.stringify(payload)).not.toContain("apiKey");
  });

  it("accepts only the known payload shape", () => {
    expect(isReadPayload({ mode: "ask", apiHost: "a.b", mock: false })).toBe(true);
    expect(isReadPayload({ mode: "rewrite", apiHost: "", mock: true })).toBe(true);
    expect(isReadPayload({ mode: "nope", apiHost: "a.b", mock: false })).toBe(false);
    expect(isReadPayload({ mode: "ask", apiHost: "a.b", mock: "yes" })).toBe(false);
    expect(isReadPayload({ mode: "ask", mock: false })).toBe(false);
    expect(isReadPayload(null)).toBe(false);
    expect(isReadPayload("ask")).toBe(false);
  });

  it("keeps the content script away from storage and the key", () => {
    const source = readFileSync(new URL("../extension/src/content.ts", import.meta.url), "utf8");
    expect(source).not.toMatch(/loadSettings/);
    expect(source).not.toMatch(/apiKey/);
    expect(source).not.toMatch(/chrome\.storage/);
  });
});

describe("M3 default reasoning effort", () => {
  it("defaults to auto so the parameter is omitted", () => {
    expect(DEFAULT_SETTINGS.reasoningEffort).toBe("auto");
    expect(sanitizeSettings({}).reasoningEffort).toBe("auto");
    expect(sanitizeSettings({ reasoningEffort: "high" }).reasoningEffort).toBe("high");
  });
});
