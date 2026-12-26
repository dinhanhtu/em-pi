// The tones the wording command knows (`wording --tone`); the server and the tone menu read the same list.
export const TONES = ["neutral", "professional", "simple", "casual", "formal", "meeting", "concise", "friendly", "academic"] as const;
export type Tone = (typeof TONES)[number];
export const DEFAULT_TONE: Tone = "neutral";
