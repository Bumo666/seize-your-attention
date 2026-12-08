import { chat } from "../../src/core/llm.ts";
import { friendlyError } from "./panelModel.ts";
import {
  MAX_MAX_CARDS,
  MIN_MAX_CARDS,
  loadSettings,
  originPatternFor,
  sanitizeSettings,
  saveSettings,
} from "./settings.ts";
import type { Settings } from "./settings.ts";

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

function maxCardsSelect(): HTMLSelectElement {
  const element = byId("maxCards");
  if (!(element instanceof HTMLSelectElement)) throw new Error("#maxCards is not a select");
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
    maxCards: Number(maxCardsSelect().value),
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

async function populate(): Promise<void> {
  const select = maxCardsSelect();
  for (let value = MIN_MAX_CARDS; value <= MAX_MAX_CARDS; value += 1) {
    const option = document.createElement("option");
    option.value = String(value);
    option.textContent = String(value);
    select.appendChild(option);
  }

  const settings = await loadSettings();
  textInput("baseUrl").value = settings.baseUrl;
  textInput("apiKey").value = settings.apiKey;
  textInput("model").value = settings.model;
  select.value = String(settings.maxCards);
}

const form = byId("form");
if (!(form instanceof HTMLFormElement)) throw new Error("#form is not a form");
form.addEventListener("submit", (event) => {
  void save(event);
});

const testButton = byId("test");
testButton.addEventListener("click", () => {
  void testConnection();
});

void populate();
