// The tones the wording command knows (`wording --tone`); the server and the tone menu read the same list.
export const TONES = ["neutral", "professional", "simple", "casual", "formal", "meeting", "concise", "friendly", "academic"] as const;
export type Tone = (typeof TONES)[number];
export const DEFAULT_TONE: Tone = "neutral";

/** One thing `wording --check` found in a draft: the words as written, what to put instead, and why. */
export interface WordingIssue {
  original: string;
  suggestion: string;
  reason: string;
  severity: string;
}
