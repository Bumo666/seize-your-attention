import { afterEach, describe, expect, it, vi } from "vitest";
import { chat } from "../src/core/llm.ts";
import type { ChatConfig } from "../src/core/llm.ts";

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
