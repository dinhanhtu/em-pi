// Listens on the desktop session bus for every org.freedesktop.Notifications.Notify call and records it for the Inbox
// (os-notices.ts). It watches the bus with `busctl monitor`, so it works with whatever notification daemon shows them, and
// only sees what arrives while the server runs. Linux with busctl only; elsewhere it does nothing.

import type { Subprocess } from "bun";
import { osNotices, type NoticeInput, type OsNoticeLog } from "./os-notices.ts";

const MATCH = "type='method_call',interface='org.freedesktop.Notifications',member='Notify'";
export const RESTART_MS = 5_000;

/** One `busctl monitor --json=short` line -> a notice, or null when it is not a Notify call. */
export function parseNotify(line: string): NoticeInput | null {
  try {
    const msg = JSON.parse(line) as { member?: string; "timestamp-realtime"?: number; payload?: { data?: unknown[] } };
    if (msg.member !== "Notify") return null;
    const [app, , , summary, body, , hints] = msg.payload?.data ?? [];
    const entry = ((hints as { "desktop-entry"?: { data?: unknown } } | undefined)?.["desktop-entry"]?.data) ?? "";
    const us = msg["timestamp-realtime"];
    return {
      app: app || entry,
      title: summary,
      body,
      at: typeof us === "number" ? Math.round(us / 1000) : undefined,
    };
  } catch {
    return null;
  }
}

export class OsNoticeListener {
  private proc: Subprocess<"ignore", "pipe", "ignore"> | null = null;
  private stopped = false;

  constructor(private readonly log: OsNoticeLog = osNotices(), private readonly cmd: string[] = ["busctl", "--user", "monitor", "--json=short", "--match", MATCH]) {}

  start(): void {
    if (process.platform !== "linux" || Bun.which(this.cmd[0]!) === null) return;
    void this.run();
  }

  stop(): void {
    this.stopped = true;
    this.proc?.kill();
  }

  private async run(): Promise<void> {
    while (!this.stopped) {
      try {
        this.proc = Bun.spawn(this.cmd, { stdin: "ignore", stdout: "pipe", stderr: "ignore" });
        await this.read(this.proc.stdout);
        await this.proc.exited;
      } catch (err) {
        console.warn(`os notice listener: ${(err as Error).message}`);
      }
      if (!this.stopped) await Bun.sleep(RESTART_MS); // the bus restarted or the monitor died
    }
  }

  private async read(out: ReadableStream<Uint8Array>): Promise<void> {
    const dec = new TextDecoder();
    let pending = "";
    for await (const chunk of out) {
      const lines = (pending + dec.decode(chunk, { stream: true })).split("\n");
      pending = lines.pop() ?? "";
      for (const line of lines) {
        const notice = parseNotify(line);
        if (!notice) continue;
        try {
          this.log.add(notice);
        } catch (err) {
          console.warn(`os notice not saved: ${(err as Error).message}`); // a full disk must not end the listener
        }
      }
    }
  }
}
