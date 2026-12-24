// Sends one message line to an agent's input box: clear, type, Enter, and make sure the box let go of it.

import { composerText } from "./composer.ts";

/** What delivers keys to a pane; each backend (tmux, rex, pty, nvim channel) supplies its own. */
export interface LineIO {
  key(name: "C-u" | "Enter"): Promise<unknown>;
  text(text: string): Promise<unknown>;
  /** A plain capture of the pane's last lines. */
  screen(): Promise<string>;
}

const RETRIES = 6;
const WAIT_MS = 400;
const squash = (s: string): string => s.replace(/\s+/g, "");

/**
 * omp can drop an Enter that arrives while it still looks at a path in the text (how long that takes depends on the
 * folder), leaving the message sitting in the box. So after Enter the box is read: while it still holds the end of the
 * message, Enter is pressed again. A pane with no composer to read is left after the one Enter.
 */
export async function typeLine(io: LineIO, text: string, pause: (ms: number) => Promise<unknown> = Bun.sleep): Promise<void> {
  await io.key("C-u");
  await io.text(text);
  await io.key("Enter");
  const tail = squash(text).slice(-24);
  if (!tail) return;
  for (let i = 0; i < RETRIES; i++) {
    await pause(WAIT_MS);
    const box = composerText(await io.screen());
    if (box === null || !squash(box).includes(tail)) return;
    await io.key("Enter");
  }
}
