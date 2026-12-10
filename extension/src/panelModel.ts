// Pure view-model logic for the in-page panel. Kept free of DOM and chrome APIs so it
// can be unit-tested directly.

import type { Card } from "../../src/core/types.ts";
import type { RewriteResult } from "../../src/core/rewrite.ts";
import { labelsFor } from "./panelText.ts";

export type PanelStatus = "loading" | "ready" | "unchanged" | "error";

export interface PanelAddition {
  text: string;
  cardId: string;
  title: string;
  titleZh: string;
  sourceName: string;
  sourceUrl: string;
  license: string;
}

export interface PanelModel {
  mode: "rewrite";
  status: PanelStatus;
  rewritten: string;
  additions: PanelAddition[];
  message: string;
  showSettingsLink: boolean;
  /** Set when the result came from demo mode; the panel shows a "mock" badge. */
  mock?: boolean;
  /** Offer the "Try mock mode" button (shown when no API key is set). */
  offerMock?: boolean;
}

export interface FriendlyError {
  message: string;
  showSettingsLink: boolean;
}

export const LOADING_MESSAGE = "Rewriting…";
export const UNCHANGED_MESSAGE = "Already clear — nothing to add";

export function loadingPanelModel(): PanelModel {
  return {
    mode: "rewrite",
    status: "loading",
    rewritten: "",
    additions: [],
    message: LOADING_MESSAGE,
    showSettingsLink: false,
  };
}

export function errorPanelModel(raw: string): PanelModel {
  const friendly = friendlyError(raw);
  return {
    mode: "rewrite",
    status: "error",
    rewritten: "",
    additions: [],
    message: friendly.message,
    showSettingsLink: friendly.showSettingsLink,
  };
}

export function buildPanelModel(result: RewriteResult, cards: Card[]): PanelModel {
  if (result.error !== undefined) return errorPanelModel(result.error);

  if (result.unchanged) {
    return {
      mode: "rewrite",
      status: "unchanged",
      rewritten: result.rewritten,
      additions: [],
      message: UNCHANGED_MESSAGE,
      showSettingsLink: false,
    };
  }

  const byId = new Map(cards.map((card) => [card.id, card]));
  const additions: PanelAddition[] = result.additions.map((addition) => {
    const card = byId.get(addition.card_id);
    return {
      text: addition.text,
      cardId: addition.card_id,
      title: card?.title ?? addition.card_id,
      titleZh: card?.title_zh ?? "",
      sourceName: card?.source.name ?? "",
      sourceUrl: card?.source.url ?? "",
      license: card?.source.license ?? "",
    };
  });

  return {
    mode: "rewrite",
    status: "ready",
    rewritten: result.rewritten,
    additions,
    message: "",
    showSettingsLink: false,
  };
}

// Turn raw engine / network errors into one readable line. The panel offers a settings
// link whenever the fix probably lives in the settings page.
export function friendlyError(raw: string | undefined): FriendlyError {
  const text = (raw ?? "").trim();
  if (text === "") {
    return { message: "Something went wrong. Try again.", showSettingsLink: false };
  }
  if (/^Model endpoint returned HTTP 400\b/.test(text)) {
    return { message: labelsFor("en").badRequest, showSettingsLink: true };
  }
  if (/\b401\b/.test(text) || /unauthori[sz]ed/i.test(text)) {
    return { message: "The API key was rejected (HTTP 401). Check it in Settings.", showSettingsLink: true };
  }
  if (/\b403\b/.test(text) || /\bforbidden\b/i.test(text)) {
    return {
      message: "The endpoint refused the request (HTTP 403). Check the key and model in Settings.",
      showSettingsLink: true,
    };
  }
  if (/\b404\b/.test(text)) {
    return { message: "The endpoint was not found (HTTP 404). Check the Base URL in Settings.", showSettingsLink: true };
  }
  if (/timed? ?out|timeout/i.test(text)) {
    return {
      message: "The model did not answer in time. Try again or check the Base URL in Settings.",
      showSettingsLink: true,
    };
  }
  if (/api[ _-]?key/i.test(text)) {
    return { message: "No usable API key. Add one in Settings.", showSettingsLink: true };
  }
  if (/not valid json|json object/i.test(text)) {
    return {
      message: "The model's reply could not be read. Try again or switch models in Settings.",
      showSettingsLink: true,
    };
  }
  if (/failed to fetch|network|load failed/i.test(text)) {
    return {
      message: "Could not reach the model endpoint. Check the Base URL and your network.",
      showSettingsLink: true,
    };
  }
  const oneLine = text.replace(/\s+/g, " ").slice(0, 160);
  return { message: oneLine, showSettingsLink: true };
}
