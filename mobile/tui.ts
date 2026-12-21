// A text-mode client for the dashboard, for a terminal: the phone's Panes, Inbox and Sessions, plus autopilot and notifications.
//   bun mobile/tui.ts [--url http://127.0.0.1:4790] [--token T]
// It talks to the same server as the phone (token from --token, MOBILE_DASHBOARD_TOKEN or ~/.config/em-pi/mobile-token).

import { loadToken } from "./auth.ts";
import { Api } from "./tui/api.ts";
import { App } from "./tui/app.ts";
import { renderApp } from "./tui/render.ts";
import { ENTER_SCREEN, LEAVE_SCREEN, Screen, parseKeys } from "./tui/term.ts";

function option(name: string): string | undefined {
  const i = Bun.argv.indexOf(name);
  return i > 0 ? Bun.argv[i + 1] : undefined;
}

if (Bun.argv.includes("--help") || Bun.argv.includes("-h")) {
  console.log("bun mobile/tui.ts [--url http://127.0.0.1:4790] [--token T]\nKeys: 1-4 or Tab switch · ↑↓ move · Enter open · r refresh · A autopilot · q quit");
  process.exit(0);
}
if (!process.stdin.isTTY || !process.stdout.isTTY) {
  console.error("This needs a terminal.");
  process.exit(1);
}

const api = new Api((option("--url") ?? process.env.EM_PI_URL ?? "http://127.0.0.1:4790").replace(/\/$/, ""), option("--token") ?? loadToken());
const size = () => ({ w: process.stdout.columns || 80, h: process.stdout.rows || 24 });
let dirty = false;
const screen = new Screen();
const draw = () => {
  dirty = false;
  const { w, h } = size();
  const out = screen.paint(renderApp(app), w, h);
  if (out) process.stdout.write(out);
};
const redraw = () => {
  // Several changes in one turn are one write.
  if (!dirty) (dirty = true), queueMicrotask(draw);
};
const app = new App(api, size, redraw);

const stop = new AbortController();
const timers: ReturnType<typeof setInterval>[] = [];
const leave = (code = 0): never => {
  stop.abort();
  timers.forEach(clearInterval);
  process.stdin.setRawMode(false);
  process.stdout.write(LEAVE_SCREEN);
  process.exit(code);
};

process.stdout.write(ENTER_SCREEN);
process.stdin.setRawMode(true);
process.stdin.setEncoding("utf8");
process.stdin.on("data", (data: string) => {
  for (const k of parseKeys(data)) {
    app.key(k);
    if (app.quit) leave();
  }
});
process.stdout.on("resize", redraw);
process.on("SIGTERM", () => leave());

timers.push(setInterval(() => void app.poll(), 4000), setInterval(() => void app.peek(), 1500));
void app.poll();
void api.watch((e) => {
  process.stdout.write("\x07");
  app.say(`${e.title}${e.body ? `: ${e.body.split("\n")[0]}` : ""}`);
  void app.poll();
}, stop.signal);
redraw();
