import { chat } from "../../src/core/llm.ts";
import { buildChatConfig } from "./chatConfig.ts";
import { friendlyError } from "./panelModel.ts";
import { localizedError } from "./panelText.ts";
import type { Lang } from "./panelText.ts";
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

interface OptionsText {
  title: string;
  intro: string;
  baseUrl: string;
  baseUrlNote: string;
  apiKey: string;
  model: string;
  mode: string;
  modeAsk: string;
  modeRewrite: string;
  modeNote: string;
  mockMode: string;
  mockNote: string;
  maxCards: string;
  maxCardsNote: string;
  sectionConnection: string;
  sectionUse: string;
  advanced: string;
  reasoningEffort: string;
  effortAuto: string;
  effortLow: string;
  effortMedium: string;
  effortHigh: string;
  reasoningNote: string;
  save: string;
  test: string;
  resetNote: string;
  clear: string;
  clearArmed: string;
  footnote: string;
  invalidBaseUrl: string;
  permissionDenied: string;
  required: string;
  saved: string;
  addApiKey: string;
  testing: string;
  connectionWorks: string;
  cleared: string;
  clearWarning: string;
}

const EN: OptionsText = {
  title: "Seize Your Attention — Settings",
  intro:
    "Uses your own API key. It stays in this browser on this computer, is never synced, and is sent only to the address below.",
  baseUrl: "Base URL",
  baseUrlNote: "Your prompt text is sent only to this host.",
  apiKey: "API key",
  model: "Model",
  mode: "Mode",
  modeAsk: "Ask — questions for the facts only you know (default)",
  modeRewrite: "Rewrite — classic one-shot rewrite",
  modeNote: "Ask keeps your words untouched and only appends your own answers.",
  mockMode: "Mock mode (demo, no key, no AI call)",
  mockNote: "When on, the shortcut only shows local sample questions and additions — no network, no key needed.",
  maxCards: "Max suggestions per rewrite",
  maxCardsNote: "Only used in Rewrite mode.",
  sectionConnection: "CONNECTION",
  sectionUse: "HOW IT WORKS",
  advanced: "Advanced settings",
  reasoningEffort: "Reasoning effort",
  effortAuto: "Auto — let the model decide",
  effortLow: "Low",
  effortMedium: "Medium",
  effortHigh: "High",
  reasoningNote: "Low answers fastest. Models that don't support it ignore it.",
  save: "Save",
  test: "Test connection",
  resetNote: "Removing the key takes it off this computer for good. You will need to paste it again.",
  clear: "Clear key & settings",
  clearArmed: "Click again to erase the key and settings",
  footnote:
    "Hotkey: Alt+Shift+S — change it at chrome://extensions/shortcuts (Edge: edge://extensions/shortcuts).",
  invalidBaseUrl: "Base URL must be an https:// address (or http://localhost).",
  permissionDenied: "Access to this address was denied.",
  required: "Base URL and Model are required.",
  saved: "Saved.",
  addApiKey: "Add an API key first.",
  testing: "Testing…",
  connectionWorks: "Connection works. Reply:",
  cleared: "API key and settings cleared from this computer.",
  clearWarning: "This erases the saved API key and every setting on this computer.",
};

const ZH: OptionsText = {
  title: "Seize Your Attention — 设置",
  intro:
    "使用你自己的接口密钥。它只保存在这台电脑的浏览器里，不会同步，只发往下方的接口地址。",
  baseUrl: "接口地址（Base URL）",
  baseUrlNote: "提示词只发送到这个主机。",
  apiKey: "接口密钥（API Key）",
  model: "模型",
  mode: "模式",
  modeAsk: "提问 — 只问只有你知道的信息（默认）",
  modeRewrite: "改写 — 经典的一次性改写",
  modeNote: "提问模式不会改动你的原话，只在后面追加你自己的回答。",
  mockMode: "使用模拟模式（演示用，无需密钥，不调用 AI）",
  mockNote: "打开后，按快捷键只显示本地的示例问题和补充：不联网，也不需要密钥。",
  maxCards: "每次改写最多补充几条",
  maxCardsNote: "只在改写模式下生效。",
  sectionConnection: "连接",
  sectionUse: "使用方式",
  advanced: "高级设置",
  reasoningEffort: "推理强度",
  effortAuto: "自动 — 让模型决定",
  effortLow: "低",
  effortMedium: "中",
  effortHigh: "高",
  reasoningNote: "选“低”响应更快；不支持的模型会自动忽略。",
  save: "保存",
  test: "测试连接",
  resetNote: "清除后，密钥将从此电脑永久移除。需要重新填写。",
  clear: "清除密钥和设置",
  clearArmed: "再次点击以清除密钥和设置",
  footnote: "快捷键：Alt+Shift+S — 可在 chrome://extensions/shortcuts 修改（Edge：edge://extensions/shortcuts）。",
  invalidBaseUrl: "接口地址必须是 https:// 地址（或 http://localhost）。",
  permissionDenied: "访问此地址的权限被拒绝。",
  required: "接口地址和模型为必填项。",
  saved: "已保存。",
  addApiKey: "请先填写接口密钥。",
  testing: "正在测试…",
  connectionWorks: "连接成功。回复：",
  cleared: "已从此电脑清除接口密钥和设置。",
  clearWarning: "此操作将清除此电脑上保存的接口密钥和所有设置。",
};

const lang: Lang = navigator.language.toLowerCase().startsWith("zh") ? "zh" : "en";
const text = lang === "zh" ? ZH : EN;

function applyText(element: HTMLElement, key: keyof OptionsText): void {
  element.textContent = text[key];
}

for (const element of document.querySelectorAll<HTMLElement>("[data-i18n]")) {
  const key = element.dataset.i18n as keyof OptionsText;
  applyText(element, key);
}
document.documentElement.lang = lang;
document.title = text.title;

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

function checkbox(id: string): HTMLInputElement {
  const element = byId(id);
  if (!(element instanceof HTMLInputElement) || element.type !== "checkbox") {
    throw new Error(`#${id} is not a checkbox`);
  }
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
    mode: select("mode").value,
    mock: checkbox("mock").checked,
  });
}

async function ensurePermission(baseUrl: string): Promise<boolean> {
  const pattern = originPatternFor(baseUrl);
  if (pattern === null) {
    setStatus(text.invalidBaseUrl, true);
    return false;
  }
  // request() resolves true when the permission is already granted, and it must be the
  // first async call in the click/submit handler so the user gesture still counts.
  const granted = await chrome.permissions.request({ origins: [pattern] });
  if (!granted) {
    setStatus(`${text.permissionDenied} ${new URL(baseUrl).origin}`, true);
    return false;
  }
  return true;
}

async function save(event: SubmitEvent): Promise<void> {
  event.preventDefault();
  const settings = readForm();
  if (settings.baseUrl === "" || settings.model === "") {
    setStatus(text.required, true);
    return;
  }
  // Demo mode never talks to the endpoint, so it must not ask for host permission.
  if (!settings.mock && !(await ensurePermission(settings.baseUrl))) return;

  await saveSettings(settings);
  setStatus(text.saved, false);
}

async function testConnection(): Promise<void> {
  const settings = readForm();
  if (settings.apiKey === "") {
    setStatus(text.addApiKey, true);
    return;
  }
  if (!(await ensurePermission(settings.baseUrl))) return;

  setStatus(text.testing, false);
  try {
    const reply = await chat(
      buildChatConfig(settings, 15000),
      "You are a connection test.",
      "Reply with the single word: ok",
    );
    const preview = reply.trim().replace(/\s+/g, " ").slice(0, 60);
    setStatus(`${text.connectionWorks} ${preview}`, false);
  } catch (error) {
    const message = friendlyError(error instanceof Error ? error.message : String(error)).message;
    setStatus(localizedError(message, lang), true);
  }
}

let clearArmedUntil = 0;

function disarmClear(): void {
  clearArmedUntil = 0;
  applyText(button("clear"), "clear");
  button("clear").classList.remove("armed");
}

async function clearEverything(): Promise<void> {
  await chrome.storage.local.remove(SETTINGS_STORAGE_KEY);
  await populate();
  setStatus(text.cleared, false);
}

function onClearClick(): void {
  const now = Date.now();
  if (now > clearArmedUntil) {
    clearArmedUntil = now + CLEAR_CONFIRM_WINDOW_MS;
    applyText(button("clear"), "clearArmed");
    button("clear").classList.add("armed");
    setStatus(text.clearWarning, false);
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
  select("mode").value = settings.mode;
  checkbox("mock").checked = settings.mock;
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
