import { describe, expect, it } from "vitest";
import { classify } from "../src/core/classify.ts";
import type { TaskType } from "../src/core/types.ts";

describe("classify — task types", () => {
  const cases: Array<[string, TaskType]> = [
    ["帮我写个爬虫", "coding"],
    ["帮我重构这个 C++ 项目", "refactor"],
    ["这段代码报错了，怎么排查", "debugging"],
    ["帮我润色一下这段文案", "writing"],
    ["解释一下什么是闭包", "learning"],
    ["帮我分析这份 Excel 数据", "data"],
    ["帮我设计一个登录界面", "design"],
    ["用 Claude Code 搭一个工作流", "agent"],
    ["论文的实验结果怎么整理", "research"],
    ["Write an essay about the moon", "writing"],
    ["Refactor this module before we ship", "refactor"],
    ["Debug this traceback", "debugging"],
    ["Merge these CSV files", "data"],
    ["Design a logo for a coffee shop", "design"],
    ["Explain how TCP works", "learning"],
    ["Set up an agent workflow in Claude Code", "agent"],
    ["This function is broken", "debugging"],
    ["Please refactor and clean up this script", "refactor"],
    ["为什么我的代码报错", "debugging"],
  ];

  it.each(cases)("classifies %j as %s", (text, expected) => {
    const result = classify(text);
    expect(result.types[0]).toBe(expected);
    expect(result.trivial).toBe(false);
  });

  it("returns up to three types ordered by strength", () => {
    const result = classify("用 Python 写脚本处理 CSV 数据并画图表");
    expect(result.types.length).toBeLessThanOrEqual(3);
    expect(result.types).toContain("coding");
    expect(result.types).toContain("data");
    expect(result.types[0]).toBe("data");
  });

  it("keeps the stronger signal first even when a passing word also matches", () => {
    const result = classify("Debug this traceback in Python");
    expect(result.types[0]).toBe("debugging");
    expect(result.types).toContain("coding");
  });

  it("falls back to general when nothing matches", () => {
    const result = classify("今天天气不错");
    expect(result.types).toEqual(["general"]);
    expect(result.trivial).toBe(false);
  });
});

describe("classify — trivial inputs", () => {
  const trivialCases = [
    "",
    "   ",
    "你好",
    "你好呀！",
    "谢谢！",
    "多谢啦",
    "hi",
    "thank you so much",
    "OK",
    "收到",
    "What is the capital of France?",
    "为什么天空是蓝色的？",
    "什么是闭包？",
  ];

  it.each(trivialCases)("treats %j as trivial", (text) => {
    const result = classify(text);
    expect(result.trivial).toBe(true);
    expect(result.types).toEqual(["general"]);
  });

  it("does not treat a greeting followed by a task as trivial", () => {
    const result = classify("你好，帮我写个 Python 脚本");
    expect(result.trivial).toBe(false);
    expect(result.types[0]).toBe("coding");
  });
});
