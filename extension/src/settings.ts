// Settings live in chrome.storage.local (never sync) so the API key stays on this computer.

export interface Settings {
  baseUrl: string;
  apiKey: string;
  model: string;
  maxCards: number;
}

export const SETTINGS_STORAGE_KEY = "sya.settings";
export const MIN_MAX_CARDS = 1;
export const MAX_MAX_CARDS = 6;

export const DEFAULT_SETTINGS: Settings = {
  baseUrl: "https://api.openai.com/v1",
  apiKey: "",
  model: "gpt-4o-mini",
  maxCards: 3,
};

export function sanitizeSettings(raw: unknown): Settings {
  const data = (typeof raw === "object" && raw !== null ? raw : {}) as Record<string, unknown>;

  const baseUrl =
    typeof data.baseUrl === "string" && data.baseUrl.trim() !== ""
      ? data.baseUrl.trim().replace(/\/+$/, "")
      : DEFAULT_SETTINGS.baseUrl;
  const apiKey = typeof data.apiKey === "string" ? data.apiKey.trim() : DEFAULT_SETTINGS.apiKey;
  const model =
    typeof data.model === "string" && data.model.trim() !== ""
      ? data.model.trim()
      : DEFAULT_SETTINGS.model;

  const maxRaw = typeof data.maxCards === "number" ? data.maxCards : Number(data.maxCards);
  const maxCards = Number.isFinite(maxRaw)
    ? Math.min(MAX_MAX_CARDS, Math.max(MIN_MAX_CARDS, Math.round(maxRaw)))
    : DEFAULT_SETTINGS.maxCards;

  return { baseUrl, apiKey, model, maxCards };
}

export async function loadSettings(): Promise<Settings> {
  const stored = await chrome.storage.local.get(SETTINGS_STORAGE_KEY);
  return sanitizeSettings(stored[SETTINGS_STORAGE_KEY]);
}

export async function saveSettings(settings: Settings): Promise<void> {
  await chrome.storage.local.set({ [SETTINGS_STORAGE_KEY]: sanitizeSettings(settings) });
}

// Origin pattern to request at runtime. The manifest allows https everywhere and
// http only on localhost, so anything else is rejected before we ask.
export function originPatternFor(baseUrl: string): string | null {
  let url: URL;
  try {
    url = new URL(baseUrl);
  } catch {
    return null;
  }
  if (url.protocol === "https:") return `${url.origin}/*`;
  if (url.protocol === "http:" && url.hostname === "localhost") return `${url.origin}/*`;
  return null;
}
