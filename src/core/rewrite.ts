import type { Card, TaskType } from "./types.ts";
import { classify } from "./classify.ts";
import { selectCards } from "./select.ts";
import { chat as defaultChat } from "./llm.ts";
import type { ChatConfig, ChatFn } from "./llm.ts";
import { buildSystemPrompt, buildUserMessage } from "./systemPrompt.ts";

export interface Addition {
  card_id: string;
  text: string;
}

export interface RewriteResult {
  unchanged: boolean;
  rewritten: string;
  additions: Addition[];
  types: TaskType[];
  selectedCards: string[];
  skipped?: "trivial" | "no-cards";
  error?: string;
}

export interface RewriteOptions {
  chat?: ChatFn;
  /** How many candidate cards to show the model (default 10). */
  candidates?: number;
  /** How many cards the model may actually use (default 3). */
  maxCards?: number;
  signal?: AbortSignal;
}

interface ModelReply {
  unchanged?: unknown;
  rewritten?: unknown;
  additions?: unknown;
}

function stripFence(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed.startsWith("```")) return trimmed;
  const firstNewline = trimmed.indexOf("\n");
  const body = firstNewline === -1 ? trimmed.slice(3) : trimmed.slice(firstNewline + 1);
  const closing = body.lastIndexOf("```");
  return (closing === -1 ? body : body.slice(0, closing)).trim();
}

export async function rewrite(
  text: string,
  cards: Card[],
  config: ChatConfig,
  opts: RewriteOptions = {},
): Promise<RewriteResult> {
  const { types, trivial } = classify(text);

  if (trivial) {
    return { unchanged: true, rewritten: text, additions: [], types, selectedCards: [], skipped: "trivial" };
  }

  const selected = selectCards(cards, types, opts.candidates ?? 10);
  const selectedCards = selected.map((card) => card.id);

  if (selected.length === 0) {
    return { unchanged: true, rewritten: text, additions: [], types, selectedCards, skipped: "no-cards" };
  }

  const fail = (message: string): RewriteResult => ({
    unchanged: true,
    rewritten: text,
    additions: [],
    types,
    selectedCards,
    error: message,
  });

  const chatFn = opts.chat ?? defaultChat;
  const raw = await chatFn(
    config,
    buildSystemPrompt(Math.min(opts.maxCards ?? 3, selected.length)),
    buildUserMessage(text, selected),
    opts.signal,
  );

  let reply: ModelReply;
  try {
    // Some models wrap the JSON in a sentence; fall back to the outermost {...}.
    let body = stripFence(raw);
    if (!body.startsWith("{")) {
      const start = body.indexOf("{");
      const end = body.lastIndexOf("}");
      if (start !== -1 && end > start) body = body.slice(start, end + 1);
    }
    const parsed: unknown = JSON.parse(body);
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
      return fail("Model reply was not a JSON object");
    }
    reply = parsed as ModelReply;
  } catch {
    return fail("Model reply was not valid JSON");
  }

  if (typeof reply.rewritten !== "string" || reply.rewritten.trim() === "") {
    return fail("Model reply is missing a rewritten prompt");
  }

  const allowed = new Set(selectedCards);
  const additions: Addition[] = [];
  if (Array.isArray(reply.additions)) {
    for (const entry of reply.additions) {
      if (typeof entry !== "object" || entry === null) continue;
      const { card_id, text: additionText } = entry as { card_id?: unknown; text?: unknown };
      if (typeof card_id !== "string" || !allowed.has(card_id)) continue;
      if (typeof additionText !== "string" || additionText.trim() === "") continue;
      additions.push({ card_id, text: additionText });
    }
  }

  const unchanged = reply.unchanged === true;
  return {
    unchanged,
    rewritten: unchanged ? text : reply.rewritten,
    additions: unchanged ? [] : additions,
    types,
    selectedCards,
  };
}
