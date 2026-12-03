import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { handleApi } from "../routes.ts";
import { isScrolled, leaveScrollback } from "../tmux.ts";

const hasTmux = Bun.which("tmux") !== null;
const SESSION = `emtest-scroll-${process.pid}`;
const sh = (cmd: string[]) => Bun.spawnSync(cmd, { stdout: "pipe", stderr: "pipe" }).stdout.toString().trim();
let pane = "";

beforeAll(async () => {
  if (!hasTmux) return;
  sh(["tmux", "new-session", "-d", "-s", SESSION, "-x", "80", "-y", "20", "bash --norc -c 'seq 1 200; read'"]);
  await Bun.sleep(700);
  pane = sh(["tmux", "list-panes", "-t", SESSION, "-F", "#{pane_id}"]);
});
afterAll(() => {
  if (hasTmux) sh(["tmux", "kill-session", "-t", SESSION]);
});

const scrollUp = () => {
  sh(["tmux", "copy-mode", "-t", pane]);
  sh(["tmux", "send-keys", "-t", pane, "-X", "page-up"]);
};
const ctx = { token: "t" } as Parameters<typeof handleApi>[2];
const call = (action: string, method: string, auth = "Bearer t") => {
  const u = `http://x/api/panes/${encodeURIComponent(pane)}/${action}`;
  return handleApi(new Request(u, { method, headers: { authorization: auth } }), new URL(u), ctx).then((r) => r!);
};

describe.skipIf(!hasTmux)("back to the live bottom of a pane", () => {
  test("a pane scrolled up reports it, and leaving puts it back at the bottom", async () => {
    expect(await isScrolled(pane)).toBe(false);
    scrollUp();
    expect(await isScrolled(pane)).toBe(true);
    expect(await leaveScrollback(pane)).toBe(true);
    expect(await isScrolled(pane)).toBe(false);
  });

  test("leaving a pane that is not scrolled changes nothing; a missing pane is reported", async () => {
    expect(await leaveScrollback(pane)).toBe(true);
    expect(await isScrolled(pane)).toBe(false);
    expect(await leaveScrollback("%999999")).toBe(false);
    expect(await isScrolled("%999999")).toBeNull();
  });

  test("the routes: scrolled state is readable, Bottom needs a write token and does the job", async () => {
    scrollUp();
    expect(await (await call("scroll", "GET")).json()).toEqual({ ok: true, scrolled: true });
    expect((await call("bottom", "POST", "Bearer wrong")).status).toBeGreaterThanOrEqual(401);
    expect(await isScrolled(pane)).toBe(true); // refused, so still scrolled
    expect((await call("bottom", "POST")).status).toBe(200);
    expect(await (await call("scroll", "GET")).json()).toEqual({ ok: true, scrolled: false });
  });
});
