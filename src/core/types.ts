// Shared card shape. Mirrors docs/card-spec.md. Keep this folder free of Node APIs.

export const TASK_TYPES = [
  "coding",
  "debugging",
  "refactor",
  "research",
  "data",
  "writing",
  "design",
  "learning",
  "agent",
  "general",
] as const;

export type TaskType = (typeof TASK_TYPES)[number];

export type CardLicense = "MIT" | "anthropic-paraphrase" | "original";

export interface CardSource {
  name: string;
  url: string;
  license: CardLicense;
}

export interface CardExample {
  before: string;
  after: string;
}

// Elicit mode: one question asked before the request is sent. See docs/design-elicit.md.
export interface Question {
  id: string;
  card_id: string | null;
  question: string;
  options: string[];
  /** Added to the request when answered; contains {answer} exactly once. */
  sentence: string;
}

export interface Card {
  id: string;
  title: string;
  title_zh: string;
  source: CardSource;
  task_types: TaskType[];
  when: string;
  skip_when: string;
  add: string;
  add_zh: string;
  guard: string;
  example: CardExample;
  weight: 1 | 2 | 3;
}

// Intake card (elicit mode): one fact an expert asks for before starting. See docs/card-spec.md.
export interface IntakeCard {
  id: string;
  title: string;
  title_zh: string;
  source: CardSource;
  task_types: TaskType[];
  ask: string;
  ask_zh: string;
  why: string;
  skip_when: string;
  weight: 1 | 2 | 3;
}
