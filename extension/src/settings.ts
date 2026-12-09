// Settings live in chrome.storage.local (never sync) so the API key stays on this computer.

export type ReasoningEffort = "auto" | "low" | "medium" | "high";

export const REASONING_EFFORTS: readonly ReasoningEffort[] = ["auto", "low", "medium", "high"];

/** ask = elicit (questions, default); rewrite = the classic one-shot rewrite. */
export type Mode = "ask" | "rewrite";

export const MODES: readonly Mode[] = ["ask", "rewrite"];

export interface Settings {
  baseUrl: string;
  apiKey: string;
  model: string;
  maxCards: number;
  reasoningEffort: ReasoningEffort;
  mode: Mode;
  /** Demo mode: answer from local cards only — no network, no key, no AI call. */
  mock: boolean;
}

export const SETTINGS_STORAGE_KEY = "sya.settings";
export const MIN_MAX_CARDS = 1;
export const MAX_MAX_CARDS = 6;

export const DEFAULT_SETTINGS: Settings = {
  baseUrl: "https://api.openai.com/v1",
  apiKey: "",
  model: "gpt-4o-mini",
  maxCards: 3,
  // "auto" omits reasoning_effort entirely, which is what providers that reject the
  // parameter (plain OpenAI chat models) need by default.
  reasoningEffort: "auto",
  mode: "ask",
  mock: false,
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

  const effort = data.reasoningEffort;
  const reasoningEffort = REASONING_EFFORTS.includes(effort as ReasoningEffort)
    ? (effort as ReasoningEffort)
    : DEFAULT_SETTINGS.reasoningEffort;

  const rawMode = data.mode;
  const mode = MODES.includes(rawMode as Mode) ? (rawMode as Mode) : DEFAULT_SETTINGS.mode;

  const mock = typeof data.mock === "boolean" ? data.mock : DEFAULT_SETTINGS.mock;

  return { baseUrl, apiKey, model, maxCards, reasoningEffort, mode, mock };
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

// The panel tells the person which host their prompt text goes to, so it needs the host alone.
export function hostFromBaseUrl(baseUrl: string): string {
  try {
    return new URL(baseUrl).host;
  } catch {
    return "";
  }
}
