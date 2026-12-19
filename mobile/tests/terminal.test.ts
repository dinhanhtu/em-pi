import { afterEach, describe, expect, test } from "bun:test";
import { attachArgs, Terminals, termPath, ttydArgs, type Launched } from "../terminal.ts";
import { handleTerminal } from "../terminal-routes.ts";
import { originAllowed } from "../terminal-origin.ts";

const pane = { paneId: "%7", session: "work" };

describe("terminal commands", () => {
  test("a web terminal joins the pane's session as its own client and lands on the pane", () => {
    expect(attachArgs("work", "%7").join(" ")).toBe("tmux new-session -t work ; set-option destroy-unattached on ; select-window -t %7 ; select-pane -t %7");
    const args = ttydArgs("/run/t/7.sock", "%7", "work");
    expect(args.slice(0, 6)).toEqual(["ttyd", "-W", "-i", "/run/t/7.sock", "-b", "/term/7"]);
    expect(args.slice(-attachArgs("work", "%7").length)).toEqual(attachArgs("work", "%7"));
    expect(termPath("%12")).toBe("/term/12");
  });
});

describe("Terminals", () => {
  const killed: string[] = [];
  const made: { args: string[]; exit: () => void }[] = [];
  let clock = 0;
  let readyFails = false;
  const make = (max = 2) =>
    new Terminals({
      launch: (args): Launched => {
        let exit!: () => void;
        const exited = new Promise<void>((r) => (exit = r));
        made.push({ args, exit });
        return { kill: () => killed.push(args[3]!), exited };
      },
      ready: async () => {
        if (readyFails) throw new Error("did not start");
      },
      socketPath: (n) => `/s/${n}.sock`,
      now: () => clock,
      idleMs: 1000,
      max,
    });
  afterEach(() => {
    killed.length = 0;
    made.length = 0;
    clock = 0;
    readyFails = false;
  });

  test("opening a pane twice reuses its ttyd; another pane gets its own", async () => {
    const t = make();
    const a = await t.open(pane);
    expect((await t.open(pane)).sock).toBe(a.sock);
    expect((await t.open({ paneId: "%8", session: "work" })).sock).not.toBe(a.sock);
    expect(made).toHaveLength(2);
    t.closeAll();
  });

  test("refuses to open more than the limit", async () => {
    const t = make(1);
    await t.open(pane);
    await expect(t.open({ paneId: "%8", session: "work" })).rejects.toThrow(/At most 1/);
    t.closeAll();
  });

  test("idle ones are stopped, but never one with an open socket", async () => {
    const t = make();
    const busy = await t.open(pane);
    await t.open({ paneId: "%8", session: "work" });
    busy.sockets = 1;
    clock = 5000;
    t.reap();
    expect(killed).toEqual(["/s/8.sock"]);
    expect(t.get("7")).toBeDefined();
    expect(t.get("8")).toBeUndefined();
    t.closeAll();
  });

  test("a ttyd that never answers is killed and not kept", async () => {
    const t = make();
    readyFails = true;
    await expect(t.open(pane)).rejects.toThrow("did not start");
    expect(killed).toEqual(["/s/7.sock"]);
    expect(t.get("7")).toBeUndefined();
  });

  test("a ttyd that exits is forgotten, so the next open starts a fresh one", async () => {
    const t = make();
    await t.open(pane);
    made[0]!.exit();
    await Bun.sleep(0);
    expect(t.get("7")).toBeUndefined();
    await t.open(pane);
    expect(made).toHaveLength(2);
    t.closeAll();
  });
});

describe("terminal routes", () => {
  const req = (path: string, init: RequestInit = {}) => new Request(`http://x${path}`, init);
  const call = (path: string, token: string | null, init: RequestInit = {}) => handleTerminal(req(path, init), new URL(`http://x${path}`), {} as never, token);

  test("other paths are not terminal routes", async () => {
    expect(await call("/api/panes", "t")).toBeNull();
  });

  test("every terminal route needs the token; with none configured they are refused", async () => {
    expect(((await call("/term/7/", "t")) as Response).status).toBe(401);
    expect(((await call("/api/panes/%257/terminal", "t", { method: "POST" })) as Response).status).toBe(401);
    expect(((await call("/api/panes/%257/termkey", null)) as Response).status).toBe(403);
  });

  test("a pane with no terminal open has nothing to proxy, and ids are checked", async () => {
    const auth = { headers: { authorization: "Bearer t" } };
    expect(((await call("/term/7/", "t", auth)) as Response).status).toBe(404);
    expect(((await call("/api/panes/nope/terminal", "t", { ...auth, method: "POST" })) as Response).status).toBe(400);
    expect(((await call("/api/panes/%257/terminal", "t", auth)) as Response).status).toBe(405); // GET on a POST route
  });
});

describe("terminal websocket origin", () => {
  const upgrade = (origin: string | null, extra: Record<string, string> = {}) =>
    new Request("http://dash.local:4790/term/7/ws", { headers: { upgrade: "websocket", host: "dash.local:4790", ...(origin ? { origin } : {}), ...extra } });
  const allowed = (r: Request, pub = "") => originAllowed(r, new URL(r.url), pub);

  test("the dashboard's own page, the public address and a tunnel host are allowed", () => {
    expect(allowed(upgrade("http://dash.local:4790"))).toBe(true);
    expect(allowed(upgrade("https://em.example.com"), "https://em.example.com")).toBe(true);
    expect(allowed(upgrade("https://em.example.com", { "x-forwarded-host": "em.example.com" }))).toBe(true);
  });

  test("another site is refused, and so is a malformed Origin", () => {
    expect(allowed(upgrade("https://evil.example"))).toBe(false);
    expect(allowed(upgrade("http://dash.local:4791"))).toBe(false);
    expect(allowed(upgrade("null"))).toBe(false);
  });

  test("a client that sends no Origin is not a browser page and passes", () => {
    expect(allowed(upgrade(null))).toBe(true);
  });

  test("the route answers 403 to a cross-site upgrade before it looks for a terminal", async () => {
    const r = upgrade("https://evil.example", { authorization: "Bearer t" });
    const res = (await handleTerminal(r, new URL(r.url), {} as never, "t")) as Response;
    expect(res.status).toBe(403);
    const same = upgrade("http://dash.local:4790", { authorization: "Bearer t" });
    expect(((await handleTerminal(same, new URL(same.url), {} as never, "t")) as Response).status).toBe(404);
  });
});
