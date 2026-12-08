import { describe, expect, it } from "vitest";
import { findEditableRoot, kindOf, readEditableText } from "../extension/src/editable.ts";
import {
  LOADING_MESSAGE,
  UNCHANGED_MESSAGE,
  buildPanelModel,
  friendlyError,
  loadingPanelModel,
} from "../extension/src/panelModel.ts";
import type { RewriteResult } from "../src/core/rewrite.ts";
import type { Card, TaskType } from "../src/core/types.ts";

interface FakeNode {
  tagName: string;
  type?: string;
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

function makeCard(id: string, task_types: TaskType[]): Card {
  return {
    id,
    title: "Ask for an outside check",
    title_zh: "要求外部验收方式",
    source: {
      name: "pstack /sharpen",
      url: "https://github.com/backnotprop/pstack",
      license: "MIT",
    },
    task_types,
    when: "when",
    skip_when: "skip",
    add: "add",
    add_zh: "加",
    guard: "guard",
    example: { before: "a", after: "b" },
    weight: 3,
  };
}

const card = makeCard("sharpen.outside-check", ["coding"]);

describe("kindOf", () => {
  it("recognises textarea and text-like inputs", () => {
    expect(kindOf(fakeNode("TEXTAREA"))).toBe("textarea");
    expect(kindOf(fakeNode("INPUT"))).toBe("input");
    expect(kindOf(fakeNode("INPUT", null, { type: "search" }))).toBe("input");
  });

  it("rejects inputs that cannot hold prose", () => {
    expect(kindOf(fakeNode("INPUT", null, { type: "checkbox" }))).toBeNull();
    expect(kindOf(fakeNode("INPUT", null, { type: "submit" }))).toBeNull();
  });

  it("recognises contenteditable and ignores plain elements", () => {
    expect(kindOf(fakeNode("DIV", null, { isContentEditable: true }))).toBe("contenteditable");
    expect(kindOf(fakeNode("DIV"))).toBeNull();
    expect(kindOf(null)).toBeNull();
  });
});

describe("findEditableRoot", () => {
  it("returns the textarea itself", () => {
    const textarea = fakeNode("TEXTAREA");
    expect(findEditableRoot(textarea)).toBe(textarea);
  });

  it("finds a textarea nested inside layout elements", () => {
    const body = fakeNode("BODY");
    const outer = fakeNode("DIV", body);
    const form = fakeNode("FORM", outer);
    const textarea = fakeNode("TEXTAREA", form);
    expect(findEditableRoot(textarea)).toBe(textarea);
    expect(findEditableRoot(outer)).toBeNull();
  });

  it("climbs from a node inside a contenteditable to the editor root", () => {
    const editor = fakeNode("DIV", null, { isContentEditable: true });
    const paragraph = fakeNode("P", editor, { isContentEditable: true });
    const span = fakeNode("SPAN", paragraph, { isContentEditable: true });
    expect(findEditableRoot(span)).toBe(editor);
    expect(findEditableRoot(paragraph)).toBe(editor);
  });

  it("prefers a textarea/input nested inside a contenteditable", () => {
    const editor = fakeNode("DIV", null, { isContentEditable: true });
    const input = fakeNode("INPUT", editor, { type: "text" });
    expect(findEditableRoot(input)).toBe(input);
  });

  it("returns null when nothing up the tree is editable", () => {
    const span = fakeNode("SPAN");
    const body = fakeNode("BODY", span);
    expect(findEditableRoot(span)).toBeNull();
    expect(findEditableRoot(body)).toBeNull();
  });
});

describe("readEditableText", () => {
  it("reads value from form fields", () => {
    expect(readEditableText({ tagName: "TEXTAREA", value: "帮我写个爬虫" })).toBe("帮我写个爬虫");
    expect(readEditableText({ tagName: "INPUT", type: "text", value: "hello" })).toBe("hello");
  });

  it("reads and trims innerText from contenteditable editors", () => {
    expect(
      readEditableText({ tagName: "DIV", isContentEditable: true, innerText: "  你好\u00a0世界\n" }),
    ).toBe("你好 世界");
  });
});

function readyResult(): RewriteResult {
  return {
    unchanged: false,
    rewritten: "帮我写个爬虫。完成前跑一个小样例并展示输出。",
    additions: [
      { card_id: "sharpen.outside-check", text: "完成前跑一个小样例并展示输出。" },
      { card_id: "unknown.card", text: "一句来源未知的补充。" },
    ],
    types: ["coding"],
    selectedCards: ["sharpen.outside-check"],
  };
}

describe("buildPanelModel", () => {
  it("maps each addition to its card title and source", () => {
    const model = buildPanelModel(readyResult(), [card]);

    expect(model.status).toBe("ready");
    expect(model.rewritten).toBe(readyResult().rewritten);
    expect(model.message).toBe("");
    expect(model.additions).toHaveLength(2);
    expect(model.additions[0]).toEqual({
      text: "完成前跑一个小样例并展示输出。",
      cardId: "sharpen.outside-check",
      title: "Ask for an outside check",
      titleZh: "要求外部验收方式",
      sourceName: "pstack /sharpen",
      sourceUrl: "https://github.com/backnotprop/pstack",
      license: "MIT",
    });
  });

  it("falls back to the card id when the card is unknown", () => {
    const model = buildPanelModel(readyResult(), [card]);
    expect(model.additions[1]?.cardId).toBe("unknown.card");
    expect(model.additions[1]?.title).toBe("unknown.card");
    expect(model.additions[1]?.sourceUrl).toBe("");
  });

  it("reports an unchanged result with the short message", () => {
    const model = buildPanelModel(
      {
        unchanged: true,
        rewritten: "你好",
        additions: [],
        types: ["general"],
        selectedCards: [],
        skipped: "trivial",
      },
      [],
    );

    expect(model.status).toBe("unchanged");
    expect(model.message).toBe(UNCHANGED_MESSAGE);
    expect(model.additions).toEqual([]);
  });

  it("turns an engine error into an error panel with a settings link", () => {
    const model = buildPanelModel(
      {
        unchanged: true,
        rewritten: "帮我写个爬虫",
        additions: [],
        types: ["coding"],
        selectedCards: ["sharpen.outside-check"],
        error: "Model endpoint returned HTTP 401: unauthorized",
      },
      [card],
    );

    expect(model.status).toBe("error");
    expect(model.message).toMatch(/401/);
    expect(model.showSettingsLink).toBe(true);
  });
});

describe("friendlyError", () => {
  it("explains a timeout", () => {
    expect(friendlyError("Model request timed out after 30000 ms").message).toMatch(/time/i);
  });

  it("explains a wrong endpoint", () => {
    expect(friendlyError("Model endpoint returned HTTP 404: not found").message).toMatch(/Base URL/);
  });

  it("explains a missing key", () => {
    expect(friendlyError("missing API key").message).toMatch(/API key/i);
  });

  it("collapses an unknown error to one short line", () => {
    const result = friendlyError("something\n  odd\nhappened");
    expect(result.message).toBe("something odd happened");
    expect(result.message.length).toBeLessThanOrEqual(160);
  });

  it("does not point at settings when there is no detail", () => {
    expect(friendlyError("")).toEqual({
      message: "Something went wrong. Try again.",
      showSettingsLink: false,
    });
  });
});

describe("loadingPanelModel", () => {
  it("starts in the rewriting state", () => {
    const model = loadingPanelModel();
    expect(model.status).toBe("loading");
    expect(model.message).toBe(LOADING_MESSAGE);
    expect(model.additions).toEqual([]);
  });
});
