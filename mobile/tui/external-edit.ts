// Hands a text to the person's own editor ($VISUAL, then $EDITOR, then vi) and returns what they leave in it. The terminal is the
// editor's while it runs, so the caller gives it up in `before` and takes it back in `after`.

import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export interface TerminalHandoff {
  before: () => void;
  after: () => void;
}

export async function externalEdit(text: string, file: string, hand: TerminalHandoff): Promise<string> {
  const editor = process.env.VISUAL || process.env.EDITOR || "vi";
  const dir = mkdtempSync(join(tmpdir(), "em-edit-")); // a private directory: the text can hold a prompt or a path the person keeps to themselves
  const path = join(dir, file);
  try {
    writeFileSync(path, text, { mode: 0o600 });
    hand.before();
    let code: number;
    try {
      // Through the shell because $EDITOR may carry options ("code -w").
      code = await Bun.spawn(["sh", "-c", `${editor} "$1"`, "sh", path], { stdin: "inherit", stdout: "inherit", stderr: "inherit" }).exited;
    } finally {
      hand.after();
    }
    if (code !== 0) throw new Error(`The editor (${editor}) stopped with code ${code}, so nothing was changed.`);
    return readFileSync(path, "utf8");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
