export interface RoutineStep {
  id: string;
  status: string;
  items?: number;
  error?: string;
  /** For a step waiting to be tried again: when (RFC 3339). */
  retryAt?: string;
  /** For a step waiting for the person: when it began waiting. */
  since?: string;
  /** When it began (ms since the epoch), and how long it ran in ms once it ended. */
  began?: number;
  took?: number;
}

export interface RoutineRun {
  routine: string;
  /** The end of what the last step printed, on a finished run. */
  result?: string;
  /** On a run that is not finished: the result of the newest finished run before it. */
  previous?: { key: string; finished: string | null; result: string };
  /** On a running run: how long the routine's finished runs usually took, in ms (only when at least 3 did, and none asked the person). */
  usualMs?: number;
  /** On a failed run: how many of the routine's newest runs failed in a row (only when two or more; counted over its last ten runs). */
  failedInRow?: number;
  key: string;
  status: "running" | "waiting" | "done" | "failed" | "abandoned";
  manual: boolean;
  started: string;
  finished: string | null;
  error: string | null;
  steps: RoutineStep[];
  /** The command running now, and whether a tick is really holding the run (only sent for a run marked running). */
  current?: { step: string; since: string };
  live?: boolean;
  task?: { index: number; total: number; pass: number; label: string };
}

/** A choice the routine file declares, such as which model a run uses. */
export interface RoutineOption {
  key: string;
  label: string;
  choices: string[];
  default: string;
  value: string;
}

export interface KnownRoutine {
  name: string;
  file?: string;
  description: string;
  days: string[];
  windows: string[];
  repeat: string | null;
  steps: number;
  paused?: { until: string | null } | null;
  next?: string | null;
  /** What a scheduled run is waiting for (a Wi-Fi network or a Bluetooth device), or null. */
  waiting?: string | null;
  loop?: { tasks: number | null; from: string | null; max: number | null; until: string | null; pass: number; over: string | null } | null;
  /** What each step does, in order. */
  plan?: PlanStep[];
  /** The folder the routine names for its commands, and the project whose `.em/routines` holds its file. */
  cwd?: string | null;
  project?: string | null;
  options?: RoutineOption[];
}

export interface PlanStep {
  id: string;
  kind: string;
  what: string;
  timeout: string | null;
  retries?: number;
  on_error?: string;
  /** The steps an `each` repeats. */
  steps?: PlanStep[];
}

export interface BadRoutineFile {
  file: string;
  error: string;
}

export interface GateOption {
  id: string;
  label: string;
  detail?: string;
}

export interface GateAnswer {
  selected: string[];
  text?: string;
  by: string;
  at: string;
}

export interface GateItem {
  id: string;
  routine: string;
  run: string;
  step: string;
  title: string;
  body: string;
  options: GateOption[];
  multi: boolean;
  min: number;
  /** `text`: answered by typing; `min` and `max` are characters. */
  input?: "text";
  max?: number;
  placeholder?: string;
  created: string;
  expires: string | null;
  status: "open" | "answered" | "expired" | "cancelled";
  answer: GateAnswer | null;
}
