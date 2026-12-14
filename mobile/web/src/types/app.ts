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
  options: { label: string; checked: boolean; disabled: boolean }[];
  /** The question takes a typed answer (omp's "Other" row). */
  other?: boolean;
}

export interface AskInfo {
  id: string;
  fields: AskField[];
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
