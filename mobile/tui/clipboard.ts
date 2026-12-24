/** OSC 52 escape sequence so copying works over SSH / tmux / local terminals alike. */
export function osc52(text: string): string {
  return `\x1b]52;c;${Buffer.from(text, "utf8").toString("base64")}\x07`;
}

/** Copies text via OSC 52 and, when available on the host, wl-copy / xclip (best-effort, never throws). */
export function copyToClipboard(text: string, write: (seq: string) => void = (s) => process.stdout.write(s)): void {
  if (process.stdout.isTTY) write(osc52(text));
  const tool = process.env.WAYLAND_DISPLAY ? ["wl-copy"] : process.env.DISPLAY ? ["xclip", "-selection", "clipboard"] : null;
  if (!tool) return;
  try {
    const proc = Bun.spawn(tool, { stdin: new Blob([text]), stdout: "ignore", stderr: "ignore" });
    proc.unref();
  } catch {
    // OSC 52 already sent; ignore missing clipboard binary.
  }
}
