// The only settings a content script may see. Never include the API key here: the key stays
// in the background / options contexts, which is where chrome.storage.local is readable.

import { hostFromBaseUrl } from "./settings.ts";
import type { Mode, Settings } from "./settings.ts";

export interface ReadPayload {
  mode: Mode;
  apiHost: string;
  mock: boolean;
}

export function readPayloadFor(settings: Settings): ReadPayload {
  return {
    mode: settings.mode,
    apiHost: hostFromBaseUrl(settings.baseUrl),
    mock: settings.mock,
  };
}

export function isReadPayload(value: unknown): value is ReadPayload {
  if (typeof value !== "object" || value === null) return false;
  const data = value as Record<string, unknown>;
  return (
    (data.mode === "ask" || data.mode === "rewrite") &&
    typeof data.apiHost === "string" &&
    typeof data.mock === "boolean"
  );
}
