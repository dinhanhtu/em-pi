/** What one device wants pushed (see `mobile/push-prefs.ts`). */
export interface NotifyPrefs {
  finish: boolean;
  needs: boolean;
  idle: boolean;
  digest?: boolean; // absent: on
  budget?: boolean; // absent: on
  quota?: boolean; // absent: on
  stalled?: boolean; // absent: off
  gate?: boolean; // absent: on
  quiet: { from: string; to: string; tz: string } | null;
}

/** A saved message to send to an agent with a tap. */
export interface Snippet {
  id: string;
  text: string;
  project?: string; // kept for one project; absent: shown in every pane
}

export interface AskField {
  question: string;
  multi: boolean;
  options: { label: string; description?: string; checked: boolean; disabled: boolean }[];
  /** The question takes a typed answer (omp's "Other" row). */
  other?: boolean;
  /** A one-line text box instead of options. */
  text?: { value: string; placeholder?: string; pattern?: string; required: boolean; minLength?: number; maxLength?: number };
  /** The sentence above a text box. */
  hint?: string;
}

export interface AskDeckCard {
  name: string;
  body: string;
  yes: string;
  no: string;
}

export interface AskDeck {
  intro: string;
  cards: AskDeckCard[];
}

export interface AskDeckState {
  index: number;
  total: number;
  done: boolean;
  tally?: string;
  note?: string;
  noteEditing?: boolean;
  previous?: string;
}

export interface AskInfo {
  id: string;
  fields: AskField[];
  deck?: AskDeck;
  deckState?: AskDeckState | null;
  supported: boolean;
}

export interface Approval {
  kind: "tool" | "confirm" | "numbered" | "buttons";
  question: string;
  id: string;
  tool: string;
  detail: string;
  options: string[];
}
