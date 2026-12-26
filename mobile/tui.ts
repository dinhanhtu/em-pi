// A text-mode client for the dashboard, for a terminal: the phone's Panes, Inbox and Sessions, plus autopilot and notifications.
//   bun mobile/tui.ts [--url http://127.0.0.1:4790] [--token T]
// It talks to the same server as the phone (token from --token, MOBILE_DASHBOARD_TOKEN or ~/.config/em-pi/mobile-token).

import { loadToken } from "./auth.ts";
import { Api } from "./tui/api.ts";
import { App } from "./tui/app.ts";
import { TuiUsage } from "./tui/usage.ts";
import { where } from "./tui/usage-context.ts";
import { renderApp } from "./tui/render.ts";
import { externalEdit } from "./tui/external-edit.ts";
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
let editing = false; // an editor has the terminal: neither a key nor a repaint may reach it
const screen = new Screen();
const draw = () => {
  dirty = false;
  if (editing) return;
  const { w, h } = size();
  const out = screen.paint(renderApp(app), w, h);
  if (out) process.stdout.write(out);
};
const redraw = () => {
  // Several changes in one turn are one write.
  if (!dirty) (dirty = true), queueMicrotask(draw);
};
const app = new App(api, size, redraw);
const usage = new TuiUsage((events) => api.post("/api/usage", { events }));
api.onResult = (method, path, status, gatewayPage) => usage.request(method, path, status, gatewayPage);
app.usage = usage;
app.edit = (text, file) =>
  externalEdit(text, file, {
    before: () => {
      editing = true;
      process.stdin.setRawMode(false);
      process.stdin.pause();
      process.stdout.write(LEAVE_SCREEN);
    },
    after: () => {
      process.stdout.write(ENTER_SCREEN);
      process.stdin.setRawMode(true);
      process.stdin.resume();
      editing = false;
      screen.reset();
      redraw();
    },
  });
usage.screen(where(app));

const stop = new AbortController();
const timers: ReturnType<typeof setInterval>[] = [];
let leaving = false;
const leave = async (code = 0): Promise<void> => {
  if (leaving) return;
  leaving = true;
  stop.abort();
  timers.forEach(clearInterval);
  process.stdin.setRawMode(false);
  process.stdout.write(LEAVE_SCREEN);
  // The last visit goes out with the rest, but a server that is away must not hold the terminal.
  await Promise.race([usage.close(), new Promise((r) => setTimeout(r, 800))]);
  process.exit(code);
};

process.stdout.write(ENTER_SCREEN);
process.stdin.setRawMode(true);
process.stdin.setEncoding("utf8");
process.stdin.on("data", (data: string) => {
  if (editing) return;
  const keys = parseKeys(data);
  for (const k of keys) {
    if (leaving) return;
    app.key(k, keys.length > 1);
    if (app.quit) void leave();
  }
});
process.stdout.on("resize", redraw);
process.on("SIGTERM", () => void leave());

timers.push(setInterval(() => void app.poll(true), 4000), setInterval(() => void app.peek(true), 1500), setInterval(() => void usage.flush(), 15_000));
void app.poll();
void api.watch((e) => {
  process.stdout.write("\x07");
  app.say(`${e.title}${e.body ? `: ${e.body.split("\n")[0]}` : ""}`);
  void app.poll();
}, stop.signal);
redraw();
