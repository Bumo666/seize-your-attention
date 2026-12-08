import type { Card, TaskType } from "./types.ts";

// Score = card weight + 2 per matching task type (the first, strongest detected
// type is worth 3). Cards that match no detected type are never selected.
export function selectCards(cards: Card[], types: TaskType[], max = 5): Card[] {
  const scored = cards
    .map((card) => {
      const matchedTypes = types.filter((type) => card.task_types.includes(type));
      if (matchedTypes.length === 0) return null;
      const bonus = matchedTypes.reduce(
        (sum, type) => sum + (type === types[0] ? 3 : 2),
        0,
      );
      return { card, score: card.weight + bonus };
    })
    .filter((entry): entry is { card: Card; score: number } => entry !== null);

  scored.sort((a, b) => b.score - a.score || (a.card.id < b.card.id ? -1 : a.card.id > b.card.id ? 1 : 0));

  return scored.slice(0, Math.max(0, max)).map((entry) => entry.card);
}
