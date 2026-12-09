// Service worker: the hotkey handler. It asks the content script for the focused text,
// runs the engine here (so the model fetch happens against the extension's host
// permissions, not the page's), and sends the result back for display.

import { rewrite } from "../../src/core/rewrite.ts";
import { elicit } from "../../src/core/elicit.ts";
import type { ChatConfig } from "../../src/core/llm.ts";
import type { Card, IntakeCard } from "../../src/core/types.ts";
import { buildElicitModel } from "./elicitPanel.ts";
import type { ElicitPanelModel } from "./elicitPanel.ts";
import { mockElicit, mockRewrite } from "./mock.ts";
import { buildPanelModel, errorPanelModel } from "./panelModel.ts";
import type { PanelModel } from "./panelModel.ts";
import { loadSettings, saveSettings } from "./settings.ts";
import type { Settings } from "./settings.ts";

const COMMAND_NAME = "rewrite-prompt";
const BLOCKED_URL = /^(chrome|edge|about|devtools|chrome-extension|moz-extension|view-source):/i;
const MAX_QUESTIONS = 3;

type ShowModel = PanelModel | ElicitPanelModel;

interface ReadResponse {
  ok: boolean;
  text?: string;
}

let cardsPromise: Promise<Card[]> | null = null;
let intakePromise: Promise<IntakeCard[]> | null = null;

function loadCards(): Promise<Card[]> {
  if (cardsPromise === null) {
    cardsPromise = fetch(chrome.runtime.getURL("cards.json"))
      .then((response) => {
        if (!response.ok) throw new Error(`cards.json returned HTTP ${response.status}`);
        return response.json() as Promise<Card[]>;
      })
      .catch((error: unknown) => {
        cardsPromise = null;
        throw error;
      });
  }
  return cardsPromise;
}

function loadIntake(): Promise<IntakeCard[]> {
  if (intakePromise === null) {
    intakePromise = fetch(chrome.runtime.getURL("intake.json"))
      .then((response) => {
        if (!response.ok) throw new Error(`intake.json returned HTTP ${response.status}`);
        return response.json() as Promise<IntakeCard[]>;
      })
      .catch((error: unknown) => {
        intakePromise = null;
        throw error;
      });
  }
  return intakePromise;
}

async function readFromTab(tabId: number, requestId: string): Promise<ReadResponse | null> {
  const message = { type: "sya:read", requestId };
  try {
    return (await chrome.tabs.sendMessage(tabId, message)) as ReadResponse;
  } catch {
    try {
      await chrome.scripting.executeScript({ target: { tabId }, files: ["content.js"] });
      return (await chrome.tabs.sendMessage(tabId, message)) as ReadResponse;
    } catch (error) {
      console.warn("Seize Your Attention: cannot reach this page.", error);
      return null;
    }
  }
}

async function showInTab(tabId: number, requestId: string, model: ShowModel): Promise<void> {
  try {
    await chrome.tabs.sendMessage(tabId, { type: "sya:show", requestId, model });
  } catch {
    // Tab closed or navigated away; nothing to show.
  }
}

async function runRewrite(): Promise<void> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab === undefined || tab.id === undefined) return;
  if (tab.url !== undefined && BLOCKED_URL.test(tab.url)) return;

  const requestId = crypto.randomUUID();
  const response = await readFromTab(tab.id, requestId);
  if (response === null || !response.ok || response.text === undefined) return;

  const settings = await loadSettings();

  if (settings.mock) {
    await runMock(tab.id, requestId, response.text, settings);
    return;
  }

  if (settings.apiKey === "" || settings.baseUrl === "" || settings.model === "") {
    await showInTab(tab.id, requestId, {
      ...errorPanelModel("No API key yet — add one in Settings."),
      offerMock: true,
    });
    return;
  }

  const config: ChatConfig = {
    baseUrl: settings.baseUrl,
    apiKey: settings.apiKey,
    model: settings.model,
    timeoutMs: 45000,
    ...(settings.reasoningEffort === "auto" ? {} : { reasoningEffort: settings.reasoningEffort }),
  };

  if (settings.mode === "rewrite") {
    let cards: Card[];
    try {
      cards = await loadCards();
    } catch {
      await showInTab(
        tab.id,
        requestId,
        errorPanelModel("The card library could not be loaded. Reload the extension and try again."),
      );
      return;
    }

    try {
      const result = await rewrite(response.text, cards, config, { maxCards: settings.maxCards });
      await showInTab(tab.id, requestId, buildPanelModel(result, cards));
    } catch (error) {
      await showInTab(
        tab.id,
        requestId,
        errorPanelModel(error instanceof Error ? error.message : String(error)),
      );
    }
    return;
  }

  let intake: IntakeCard[];
  try {
    intake = await loadIntake();
  } catch {
    await showInTab(
      tab.id,
      requestId,
      errorPanelModel("The card library could not be loaded. Reload the extension and try again."),
    );
    return;
  }

  try {
    const result = await elicit(response.text, intake, config, { maxQuestions: MAX_QUESTIONS });
    await showInTab(tab.id, requestId, buildElicitModel(result, intake, response.text));
  } catch (error) {
    await showInTab(
      tab.id,
      requestId,
      errorPanelModel(error instanceof Error ? error.message : String(error)),
    );
  }
}

// Demo mode: build the result from the local cards. No fetch, no key, no host permission.
async function runMock(
  tabId: number,
  requestId: string,
  text: string,
  settings: Settings,
): Promise<void> {
  if (settings.mode === "rewrite") {
    let cards: Card[];
    try {
      cards = await loadCards();
    } catch {
      await showInTab(
        tabId,
        requestId,
        errorPanelModel("The card library could not be loaded. Reload the extension and try again."),
      );
      return;
    }
    const model: PanelModel = { ...buildPanelModel(mockRewrite(text, cards), cards), mock: true };
    await showInTab(tabId, requestId, model);
    return;
  }

  let intake: IntakeCard[];
  try {
    intake = await loadIntake();
  } catch {
    await showInTab(
      tabId,
      requestId,
      errorPanelModel("The card library could not be loaded. Reload the extension and try again."),
    );
    return;
  }
  const model: ElicitPanelModel = { ...buildElicitModel(mockElicit(text, intake), intake, text), mock: true };
  await showInTab(tabId, requestId, model);
}

// Test hook for the end-to-end browser test (tests/e2e). Only reachable from this service worker's own context.
(globalThis as { __syaRunRewrite?: () => Promise<void> }).__syaRunRewrite = runRewrite;

chrome.commands.onCommand.addListener((command) => {
  if (command === COMMAND_NAME) void runRewrite();
});

chrome.runtime.onMessage.addListener(
  (message: unknown, _sender, sendResponse: (response?: unknown) => void) => {
    const type =
      typeof message === "object" && message !== null
        ? (message as { type?: unknown }).type
        : undefined;

    if (type === "sya:open-options") {
      void chrome.runtime.openOptionsPage().catch(() => undefined);
      sendResponse({ ok: true });
      return;
    }

    if (type === "sya:enable-mock") {
      void (async () => {
        const settings = await loadSettings();
        await saveSettings({ ...settings, mock: true });
        await runRewrite();
      })();
      sendResponse({ ok: true });
    }
  },
);
