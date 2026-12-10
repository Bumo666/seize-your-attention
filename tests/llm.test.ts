import { afterEach, describe, expect, it, vi } from "vitest";
import { chat } from "../src/core/llm.ts";
import type { ChatConfig } from "../src/core/llm.ts";
import { friendlyError } from "../extension/src/panelModel.ts";
import { localizedError } from "../extension/src/panelText.ts";

const config: ChatConfig = {
  baseUrl: "http://api.test/v1/",
  apiKey: "sk-test-secret",
  model: "test-model",
  timeoutMs: 1000,
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("chat", () => {
  const completion = () => Response.json({ choices: [{ message: { content: "hello" } }] });

  it("omits temperature when a reasoning effort is set", async () => {
    const fetchMock = vi.fn(async (_url: string, _init: RequestInit) => completion());
    vi.stubGlobal("fetch", fetchMock);

    await chat({ ...config, reasoningEffort: "low", temperature: 0.6 }, "s", "u");
    const body = JSON.parse(String(fetchMock.mock.calls[0]?.[1].body));
    expect(body.reasoning_effort).toBe("low");
    expect(body).not.toHaveProperty("temperature");
  });

  it.each([
    ["temperature", config, 0.3],
    ["reasoning_effort", { ...config, reasoningEffort: "low" }, "low"],
    ["max_tokens", { ...config, maxTokens: 800 }, 800],
  ] as const)("retries a 400 without the rejected %s", async (field, settings, value) => {
    const fetchMock = vi.fn(async (_url: string, _init: RequestInit) => completion());
    fetchMock.mockResolvedValueOnce(Response.json({ error: { param: field } }, { status: 400 }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(chat(settings, "s", "u")).resolves.toBe("hello");
    const calls = fetchMock.mock.calls.map(([, init]) => JSON.parse(String(init.body)));
    expect(calls).toHaveLength(2);
    expect(calls[0]).toHaveProperty(field, value);
    const { [field]: rejected, ...remaining } = calls[0];
    expect(calls[1]).toEqual(remaining);
    expect(fetchMock.mock.calls[1]?.[1].signal).toBe(fetchMock.mock.calls[0]?.[1].signal);
  });

  it.each([
    ["unknown parameter", 1],
    ["reasoning_effort", 1],
    ["temperature", 2],
  ] as const)("reports a remaining 400 for %s without the raw response", async (detail, count) => {
    const fetchMock = vi.fn(async () => Response.json({ error: detail }, { status: 400 }));
    vi.stubGlobal("fetch", fetchMock);

    const error = await chat({ ...config, maxTokens: 800 }, "s", "u").catch((caught: Error) => caught);
    expect(error).toBeInstanceOf(Error);
    if (!(error instanceof Error)) throw new Error("Expected a rejected request");
    expect(error.message).toBe("Model endpoint returned HTTP 400");
    expect(fetchMock).toHaveBeenCalledTimes(count);
    const panel = friendlyError(error.message);
    expect(panel.showSettingsLink).toBe(true);
    expect(localizedError(error.message, "en")).toMatch(/Check the model.*Settings/);
    expect(localizedError(panel.message, "zh")).toMatch(/检查.*模型/);
  });

  it("posts to /chat/completions and returns the message content", async () => {
    const fetchMock = vi.fn(
      async (_url: string, _init?: RequestInit) =>
        new Response(JSON.stringify({ choices: [{ message: { content: "hello" } }] }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await expect(chat(config, "system", "user")).resolves.toBe("hello");

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("http://api.test/v1/chat/completions");
    expect(init.method).toBe("POST");
    const headers = init.headers as Record<string, string>;
    expect(headers.Authorization).toBe("Bearer sk-test-secret");
    const body = JSON.parse(String(init.body)) as {
      model: string;
      temperature: number;
      messages: Array<{ role: string; content: string }>;
    };
    expect(body.model).toBe("test-model");
    expect(body.temperature).toBe(0.3);
    expect(body.messages).toEqual([
      { role: "system", content: "system" },
      { role: "user", content: "user" },
    ]);
  });

  it("reports HTTP errors clearly and never includes the API key", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("invalid api key", { status: 401 })),
    );

    const error = await chat(config, "s", "u").catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(Error);
    const message = (error as Error).message;
    expect(message).toContain("401");
    expect(message).not.toContain("sk-test-secret");
  });

  it("times out and explains the limit", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        (_url: string, init?: RequestInit) =>
          new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener("abort", () => {
              reject(new DOMException("Aborted", "AbortError"));
            });
          }),
      ),
    );

    await expect(chat({ ...config, timeoutMs: 20 }, "s", "u")).rejects.toThrow(/timed out after 20 ms/);
  });

  it("reports an empty response", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify({ choices: [{ message: { content: "" } }] }), { status: 200 }),
      ),
    );

    await expect(chat(config, "s", "u")).rejects.toThrow(/empty response/i);
  });

  it("reports a response that is not JSON", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("<html>oops</html>", { status: 200 })));
    await expect(chat(config, "s", "u")).rejects.toThrow(/not valid JSON/i);
  });

  it("honors an already-aborted caller signal", async () => {
    const controller = new AbortController();
    controller.abort();
    const fetchMock = vi.fn(
      async (_url: string, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            reject(new DOMException("Aborted", "AbortError"));
          });
          if (init?.signal?.aborted) reject(new DOMException("Aborted", "AbortError"));
        }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await expect(chat(config, "s", "u", controller.signal)).rejects.toThrow(/aborted/i);
  });
});
