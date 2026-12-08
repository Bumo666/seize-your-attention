import { chat } from "../../src/core/llm.ts";
import { friendlyError } from "./panelModel.ts";
import {
  MAX_MAX_CARDS,
  MIN_MAX_CARDS,
  SETTINGS_STORAGE_KEY,
  loadSettings,
  originPatternFor,
  sanitizeSettings,
  saveSettings,
} from "./settings.ts";
import type { Settings } from "./settings.ts";

const CLEAR_CONFIRM_WINDOW_MS = 4000;
const CLEAR_LABEL = "Clear key & settings";
const CLEAR_ARMED_LABEL = "Click again to erase the key and settings";

function byId(id: string): HTMLElement {
  const element = document.getElementById(id);
  if (element === null) throw new Error(`missing element #${id}`);
  return element;
}

function textInput(id: string): HTMLInputElement {
  const element = byId(id);
  if (!(element instanceof HTMLInputElement)) throw new Error(`#${id} is not an input`);
  return element;
}

function select(id: string): HTMLSelectElement {
  const element = byId(id);
  if (!(element instanceof HTMLSelectElement)) throw new Error(`#${id} is not a select`);
  return element;
}

function button(id: string): HTMLButtonElement {
  const element = byId(id);
  if (!(element instanceof HTMLButtonElement)) throw new Error(`#${id} is not a button`);
  return element;
}

function setStatus(message: string, isError: boolean): void {
  const status = byId("status");
  status.textContent = message;
  status.className = isError ? "status status--error" : "status";
}

function readForm(): Settings {
  return sanitizeSettings({
    baseUrl: textInput("baseUrl").value,
    apiKey: textInput("apiKey").value,
    model: textInput("model").value,
    maxCards: Number(select("maxCards").value),
    reasoningEffort: select("reasoningEffort").value,
  });
}

async function ensurePermission(baseUrl: string): Promise<boolean> {
  const pattern = originPatternFor(baseUrl);
  if (pattern === null) {
    setStatus("Base URL must be an https:// address (or http://localhost).", true);
    return false;
  }
  // request() resolves true when the permission is already granted, and it must be the
  // first async call in the click/submit handler so the user gesture still counts.
  const granted = await chrome.permissions.request({ origins: [pattern] });
  if (!granted) {
    setStatus(`Access to ${new URL(baseUrl).origin} was denied.`, true);
    return false;
  }
  return true;
}

async function save(event: SubmitEvent): Promise<void> {
  event.preventDefault();
  const settings = readForm();
  if (settings.baseUrl === "" || settings.model === "") {
    setStatus("Base URL and Model are required.", true);
    return;
  }
  if (!(await ensurePermission(settings.baseUrl))) return;

  await saveSettings(settings);
  setStatus("Saved.", false);
}

async function testConnection(): Promise<void> {
  const settings = readForm();
  if (settings.apiKey === "") {
    setStatus("Add an API key first.", true);
    return;
  }
  if (!(await ensurePermission(settings.baseUrl))) return;

  setStatus("Testing…", false);
  try {
    const reply = await chat(
      {
        baseUrl: settings.baseUrl,
        apiKey: settings.apiKey,
        model: settings.model,
        timeoutMs: 15000,
        temperature: 0,
      },
      "You are a connection test.",
      "Reply with the single word: ok",
    );
    const preview = reply.trim().replace(/\s+/g, " ").slice(0, 60);
    setStatus(`Connection works. Reply: ${preview}`, false);
  } catch (error) {
    setStatus(friendlyError(error instanceof Error ? error.message : String(error)).message, true);
  }
}

let clearArmedUntil = 0;

function disarmClear(): void {
  clearArmedUntil = 0;
  button("clear").textContent = CLEAR_LABEL;
}

async function clearEverything(): Promise<void> {
  await chrome.storage.local.remove(SETTINGS_STORAGE_KEY);
  await populate();
  setStatus("API key and settings cleared from this computer.", false);
}

function onClearClick(): void {
  const now = Date.now();
  if (now > clearArmedUntil) {
    clearArmedUntil = now + CLEAR_CONFIRM_WINDOW_MS;
    button("clear").textContent = CLEAR_ARMED_LABEL;
    setStatus("This erases the saved API key and every setting on this computer.", false);
    return;
  }
  disarmClear();
  void clearEverything();
}

async function populate(): Promise<void> {
  const maxCards = select("maxCards");
  if (maxCards.options.length === 0) {
    for (let value = MIN_MAX_CARDS; value <= MAX_MAX_CARDS; value += 1) {
      const option = document.createElement("option");
      option.value = String(value);
      option.textContent = String(value);
      maxCards.appendChild(option);
    }
  }

  const settings = await loadSettings();
  textInput("baseUrl").value = settings.baseUrl;
  textInput("apiKey").value = settings.apiKey;
  textInput("model").value = settings.model;
  maxCards.value = String(settings.maxCards);
  select("reasoningEffort").value = settings.reasoningEffort;
  disarmClear();
}

const form = byId("form");
if (!(form instanceof HTMLFormElement)) throw new Error("#form is not a form");
form.addEventListener("submit", (event) => {
  void save(event);
});

button("test").addEventListener("click", () => {
  void testConnection();
});

button("clear").addEventListener("click", onClearClick);

void populate();
