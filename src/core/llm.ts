// Minimal OpenAI-compatible chat client. Browser-safe: fetch + AbortController only.

export interface ChatConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
  timeoutMs?: number;
  temperature?: number;
  maxTokens?: number;
  /** Sent as `reasoning_effort` (e.g. "low") for reasoning models; omitted when unset. Low keeps rewrites fast. */
  reasoningEffort?: string;
}

export type ChatFn = (
  config: ChatConfig,
  system: string,
  user: string,
  signal?: AbortSignal,
) => Promise<string>;

interface ChatCompletionResponse {
  choices?: Array<{ message?: { content?: unknown } }>;
}

export async function chat(
  config: ChatConfig,
  system: string,
  user: string,
  signal?: AbortSignal,
): Promise<string> {
  const timeoutMs = config.timeoutMs ?? 30000;
  const url = `${config.baseUrl.replace(/\/+$/, "")}/chat/completions`;

  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const forwardAbort = () => controller.abort();
  if (signal) {
    if (signal.aborted) controller.abort();
    else signal.addEventListener("abort", forwardAbort, { once: true });
  }

  try {
    const body: Record<string, unknown> = {
      model: config.model,
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
    };
    if (config.maxTokens !== undefined) body.max_tokens = config.maxTokens;
    if (config.reasoningEffort) body.reasoning_effort = config.reasoningEffort;
    else body.temperature = config.temperature ?? 0.3;

    const send = () => fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    let response = await send();
    if (response.status === 400) {
      const detail = await response.text();
      const rejected = detail.toLowerCase().match(/\b(?:temperature|reasoning_effort|max_tokens)\b/g)
        ?.find((field) => Object.hasOwn(body, field));
      if (rejected !== undefined) {
        delete body[rejected];
        response = await send();
      }
      if (response.status === 400) throw new Error("Model endpoint returned HTTP 400");
    }

    if (!response.ok) {
      const detail = (await response.text()).trim().slice(0, 300);
      throw new Error(
        `Model endpoint returned HTTP ${response.status}${detail ? `: ${detail}` : ""}`,
      );
    }

    let data: ChatCompletionResponse;
    try {
      data = (await response.json()) as ChatCompletionResponse;
    } catch {
      throw new Error("Model endpoint returned a response that is not valid JSON");
    }

    const content = data.choices?.[0]?.message?.content;
    if (typeof content !== "string" || content.trim() === "") {
      throw new Error("Model returned an empty response");
    }
    return content;
  } catch (error) {
    if (timedOut) {
      throw new Error(`Model request timed out after ${timeoutMs} ms`);
    }
    if (controller.signal.aborted) {
      throw new Error("Model request was aborted");
    }
    throw error instanceof Error ? error : new Error(String(error));
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", forwardAbort);
  }
}
