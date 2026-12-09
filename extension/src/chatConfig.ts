// One builder for every request the extension makes, so "Test connection" sends exactly the
// same body (temperature, reasoning effort, model) as the hotkey path.

import type { ChatConfig } from "../../src/core/llm.ts";
import type { Settings } from "./settings.ts";

export const DEFAULT_TIMEOUT_MS = 45000;

export function buildChatConfig(
  settings: Pick<Settings, "baseUrl" | "apiKey" | "model" | "reasoningEffort">,
  timeoutMs: number = DEFAULT_TIMEOUT_MS,
): ChatConfig {
  return {
    baseUrl: settings.baseUrl,
    apiKey: settings.apiKey,
    model: settings.model,
    timeoutMs,
    ...(settings.reasoningEffort === "auto" ? {} : { reasoningEffort: settings.reasoningEffort }),
  };
}
