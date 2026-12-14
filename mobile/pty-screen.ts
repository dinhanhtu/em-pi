// The screen a pty pane would show: a headless xterm fed the pane's output, so the phone can read it as rows of text the
// way tmux's capture-pane gives them, and so a cursor position exists for telling a draft from a suggestion.
import { Terminal } from "@xterm/headless";

export interface Screen {
  write(bytes: Uint8Array): void;
  /** The visible screen plus `lines` above it, as tmux's `capture-pane -S -lines`. */
  capture(lines: number): Promise<string>;
  cursor(): { x: number; y: number };
  reset(): void;
  dispose(): void;
}

export function newScreen(cols: number, rows: number): Screen {
  const term = new Terminal({ cols, rows, scrollback: 1000, allowProposedApi: true });
  const decoder = new TextDecoder();
  return {
    write: (bytes) => term.write(decoder.decode(bytes, { stream: true })),
    async capture(lines) {
      // The parser applies writes on a microtask queue; writing nothing flushes what is queued.
      await new Promise<void>((done) => term.write("", done));
      const b = term.buffer.active;
      const bottom = b.baseY + rows - 1;
      const start = Math.max(0, b.baseY - Math.max(0, lines));
      const out: string[] = [];
      for (let i = start; i <= bottom; i++) out.push(b.getLine(i)?.translateToString(true) ?? "");
      return out.join("\n");
    },
    cursor: () => ({ x: term.buffer.active.cursorX, y: term.buffer.active.cursorY }),
    reset: () => term.reset(),
    dispose: () => term.dispose(),
  };
}