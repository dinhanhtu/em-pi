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
const NAMED_BYTES: Record<string, string> = {
  Enter: "\r",
  Escape: "\x1b",
  Tab: "\t",
  Space: " ",
  BSpace: "\x7f",
  BTab: "\x1b[Z", // Shift+Tab
  Home: "\x1b[H",
  End: "\x1b[F",
  DC: "\x1b[3~", // Delete
  PageUp: "\x1b[5~",
  PageDown: "\x1b[6~",
  Up: "\x1b[A",
  Down: "\x1b[B",
  Left: "\x1b[D",
  Right: "\x1b[C",
};
// The typed keys a phone can send alone or with Ctrl / Alt. "-" is left out: tmux would read it as an option.
const PLAIN = /^[A-Za-z0-9[\]]$/;

/** The bytes for a key name: Enter, Escape, Tab, Space, BSpace (Backspace), BTab (Shift+Tab), DC (Delete), Home, End, PageUp, PageDown, Up, Down, Left, Right, one of y n x [ ], C-<letter>, or M-<a letter, digit, [ ], or a named key>. */
export function keyBytes(key: unknown): string | null {
  if (typeof key !== "string") return null;
  if (Object.hasOwn(NAMED_BYTES, key)) return NAMED_BYTES[key]!;
  if (key === "y" || key === "n" || key === "x" || key === "[" || key === "]") return key;
  if (/^C-[a-z]$/.test(key)) return String.fromCharCode(key.charCodeAt(2) - 96);
  if (key.startsWith("M-")) {
    const rest = key.slice(2);
    if (PLAIN.test(rest)) return `\x1b${rest}`;
    if (Object.hasOwn(NAMED_BYTES, rest)) return `\x1b${NAMED_BYTES[rest]}`;
  }
  return null;
}

export const isAllowedKey = (key: unknown): key is string => keyBytes(key) !== null;

export const MAX_LINE_CHARS = 4000;
// tmux and pty panes are "%N"; rex blocks join as "rx:<short block id>" (rex.ts).
export const PANE_ID_RE = /^(?:%\d+|rx:[0-9a-f]{6})$/;
// A link a chat app flattened can arrive with a raw, half-decoded escape: "%12" decodes to a control
// byte, "%99" is no escape at all. Route both as a bad id instead of throwing URIError out of the handler.
export function decodePaneId(raw: string): string | null {
  let id: string;
  try {
    id = decodeURIComponent(raw);
  } catch {
    return null;
  }
  return PANE_ID_RE.test(id) ? id : null;
}
