import type { TaskType } from "./types.ts";

/** The fields selection needs; both work cards and intake cards satisfy this. */
export interface SelectableCard {
  id: string;
  task_types: readonly TaskType[];
  weight: number;
}

// Score = card weight + 2 per matching task type (the first, strongest detected
// type is worth 3). Cards that match no detected type are never selected.
export function selectCards<T extends SelectableCard>(
  cards: readonly T[],
  types: readonly TaskType[],
  max = 5,
): T[] {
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
    .filter((entry): entry is { card: T; score: number } => entry !== null);

  scored.sort((a, b) => b.score - a.score || (a.card.id < b.card.id ? -1 : a.card.id > b.card.id ? 1 : 0));

  return scored.slice(0, Math.max(0, max)).map((entry) => entry.card);
}
