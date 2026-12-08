import { describe, expect, it } from "vitest";
import { findEditableRoot, kindOf, readEditableText } from "../extension/src/editable.ts";
import {
  LOADING_MESSAGE,
  UNCHANGED_MESSAGE,
  buildPanelModel,
  friendlyError,
  loadingPanelModel,
} from "../extension/src/panelModel.ts";
import {
  additionTag,
  detectLang,
  labelsFor,
  localizedError,
  privacyLine,
} from "../extension/src/panelText.ts";
import {
  PANEL_MAX_WIDTH,
  panelWidthFor,
  placePanel,
} from "../extension/src/placement.ts";
import {
  compositionEnded,
  compositionStarted,
  hasDraftChanged,
  holdsExactly,
  holdsRewrite,
  isAcceptKey,
  isImeKey,
} from "../extension/src/safety.ts";
import type { KeyEventLike } from "../extension/src/safety.ts";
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

function keyEvent(extra: Partial<KeyEventLike> = {}): KeyEventLike {
  return {
    key: "Enter",
    shiftKey: false,
    altKey: false,
    ctrlKey: false,
    metaKey: false,
    ...extra,
  };
}

describe("composition state", () => {
  it("blocks Enter and Tab from the moment a composition starts", () => {
    const composing = compositionStarted();
    expect(isImeKey(keyEvent(), composing)).toBe(true);
    expect(isImeKey(keyEvent({ key: "Tab" }), composing)).toBe(true);
  });

  it("lets Enter through again once the composition ended", () => {
    expect(isImeKey(keyEvent(), compositionEnded())).toBe(false);
  });

  it("trusts the event when a composition start was never seen", () => {
    expect(isImeKey(keyEvent({ isComposing: true }), compositionEnded())).toBe(true);
    expect(isImeKey(keyEvent({ keyCode: 229 }), compositionEnded())).toBe(true);
  });

  it("still treats a plain Enter as the accept key", () => {
    expect(isAcceptKey(keyEvent())).toBe(true);
    expect(isAcceptKey(keyEvent({ key: "Tab" }))).toBe(true);
    expect(isAcceptKey(keyEvent({ shiftKey: true }))).toBe(false);
    expect(isAcceptKey(keyEvent({ ctrlKey: true }))).toBe(false);
    expect(isAcceptKey(keyEvent({ key: "a" }))).toBe(false);
  });
});

describe("draft checks", () => {
  it("notices any change to the draft read at trigger time", () => {
    expect(hasDraftChanged("帮我写个爬虫", "帮我写个爬虫")).toBe(false);
    expect(hasDraftChanged("帮我写个爬虫", "帮我写个爬虫 ")).toBe(true);
    expect(hasDraftChanged("帮我写个爬虫", "帮我写个爬虫。")).toBe(true);
  });

  it("confirms the rewrite landed in the box", () => {
    expect(holdsRewrite("帮我写个爬虫。完成前跑一个小样例。", "完成前跑一个小样例。")).toBe(true);
    expect(holdsRewrite("帮我写个爬虫", "完成前跑一个小样例。")).toBe(false);
    expect(holdsRewrite("帮我写个爬虫", "")).toBe(false);
  });

  it("ignores the whitespace editors add on their own", () => {
    expect(holdsRewrite("帮我写个爬虫。\n  完成前跑一个小样例。", "完成前跑一个小样例。")).toBe(true);
    expect(holdsExactly("帮我写个爬虫。\n", "帮我写个爬虫。")).toBe(true);
    expect(holdsExactly("帮我写个爬虫。再改一句", "帮我写个爬虫。")).toBe(false);
  });
});

describe("panel placement", () => {
  const box = { top: 600, bottom: 660, left: 40 };

  it("puts the panel above the box when there is room", () => {
    const placement = placePanel({
      target: box,
      panelWidth: 420,
      panelHeight: 220,
      viewportWidth: 900,
      viewportHeight: 700,
    });
    expect(placement.above).toBe(true);
    expect(placement.top).toBe(600 - 220 - 10);
    expect(placement.left).toBe(40);
  });

  it("falls back to below when the box sits at the top of the screen", () => {
    const placement = placePanel({
      target: { top: 20, bottom: 80, left: 40 },
      panelWidth: 420,
      panelHeight: 220,
      viewportWidth: 900,
      viewportHeight: 700,
    });
    expect(placement.above).toBe(false);
    expect(placement.top).toBe(80 + 10);
  });

  it("keeps the panel on screen when the box hugs the right edge", () => {
    const placement = placePanel({
      target: { top: 600, bottom: 660, left: 820 },
      panelWidth: 420,
      panelHeight: 220,
      viewportWidth: 900,
      viewportHeight: 700,
    });
    expect(placement.left).toBe(900 - 420 - 10);
  });

  it("stays inside the viewport when neither side fits", () => {
    const placement = placePanel({
      target: { top: 300, bottom: 380, left: 40 },
      panelWidth: 420,
      panelHeight: 600,
      viewportWidth: 900,
      viewportHeight: 700,
    });
    expect(placement.top).toBeGreaterThanOrEqual(10);
    expect(placement.top + 600).toBeLessThanOrEqual(700);
  });

  it("caps the panel width and shrinks it on narrow screens", () => {
    expect(panelWidthFor(1440)).toBe(PANEL_MAX_WIDTH);
    expect(panelWidthFor(900)).toBe(PANEL_MAX_WIDTH);
    expect(panelWidthFor(320)).toBe(300);
  });
});

describe("panel wording", () => {
  it("follows the language of the prompt", () => {
    expect(detectLang("帮我写个爬虫")).toBe("zh");
    expect(detectLang("write me a crawler")).toBe("en");
    expect(labelsFor("zh").acceptHint).toMatch(/回车/);
    expect(labelsFor("en").acceptHint).toMatch(/Enter/);
  });

  it("tags an addition with the Chinese title only for Chinese prompts", () => {
    const addition = { title: "Ask for an outside check", titleZh: "要求外部验收方式" };
    expect(additionTag(addition, "zh")).toBe("要求外部验收方式");
    expect(additionTag(addition, "en")).toBe("Ask for an outside check");
    expect(additionTag({ title: "unknown.card", titleZh: "" }, "zh")).toBe("unknown.card");
  });

  it("names the host the prompt is sent to in the prompt's language", () => {
    expect(privacyLine("api.openai.com", "en")).toBe("Sent only to api.openai.com");
    expect(privacyLine("api.openai.com", "zh")).toBe("只发送到 api.openai.com");
    expect(privacyLine("", "zh")).toBe("");
  });

  it("uses no ASCII letters in Chinese labels except the product name and key names", () => {
    for (const [key, value] of Object.entries(labelsFor("zh"))) {
      // Chinese users call these keys by their English names; everything else must be Chinese.
      const withoutProductName = key === "productName" ? "" : value.replace(/(Tab|Esc)/g, "");
      expect(withoutProductName, key).not.toMatch(/[A-Za-z]/);
    }
  });

  it("has exactly the same label keys in both languages", () => {
    const zhKeys = Object.keys(labelsFor("zh")).sort();
    const enKeys = Object.keys(labelsFor("en")).sort();
    expect(zhKeys).toEqual(enKeys);
  });

  it("translates panel errors while retaining unknown technical detail", () => {
    expect(localizedError("No usable API key. Add one in Settings.", "zh")).toBe(
      "还没有可用的接口密钥，请到设置里填写。",
    );
    expect(localizedError("No API key yet — add one in Settings.", "zh")).toBe(
      "还没有可用的接口密钥，请到设置里填写。",
    );
    expect(localizedError("socket error 123", "zh")).toBe("操作失败，请重试。 socket error 123");
    expect(localizedError("No usable API key. Add one in Settings.", "en")).toBe(
      "No usable API key. Add one in Settings.",
    );
  });
});
