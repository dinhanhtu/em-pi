// Which panes count as interactive agents, and which keys may be sent to them.

const DEFAULT_AGENTS = ["omp", "agy", "claude", "opencode", "gemini", "codex"];

export function agentCommands(env: Record<string, string | undefined> = process.env): string[] {
  const extra = (env.MOBILE_AGENT_COMMANDS ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  return [...DEFAULT_AGENTS, ...extra];
}

/** Agent name for a pane whose foreground command is `command`, else null. */
export function agentOf(command: string, agents = agentCommands()): string | null {
  return agents.includes(command) ? command : null;
}

const SHELLS = new Set(["bash", "zsh", "fish", "sh", "dash", "ksh", "tcsh", "nu", "elvish", "xonsh"]);

/** Where an agent could be started in a pane whose foreground command is `command`; null when typing into it would be unsafe. */
export function launchHost(command: string): "shell" | "nvim" | null {
  if (agentOf(command)) return null;
  if (command === "nvim") return "nvim";
  return SHELLS.has(command) ? "shell" : null;
}

// Keys are mapped to the bytes a terminal sends, used where tmux cannot be
// addressed (an omp nested in an nvim :terminal buffer).
export const KEY_BYTES: Record<string, string> = {
  Enter: "\r",
  Escape: "\x1b",
  "C-c": "\x03",
  "C-l": "\x0c",
  Tab: "\t",
  Up: "\x1b[A",
  Down: "\x1b[B",
  Left: "\x1b[D",
  Right: "\x1b[C",
  y: "y",
  n: "n",
};

export function isAllowedKey(key: unknown): key is keyof typeof KEY_BYTES {
  return typeof key === "string" && Object.hasOwn(KEY_BYTES, key);
}

export const MAX_LINE_CHARS = 4000;
export const PANE_ID_RE = /^%\d+$/;
