import { afterEach, describe, expect, test } from "bun:test";
import { attachArgs, sshInfo, Terminals, termPath, ttydArgs, type Launched } from "../terminal.ts";
import { handleTerminal } from "../terminal-routes.ts";

const pane = { paneId: "%7", session: "work" };

describe("terminal commands", () => {
  test("a web terminal joins the pane's session as its own client and lands on the pane", () => {
    expect(attachArgs("work", "%7").join(" ")).toBe("tmux new-session -t work ; set-option destroy-unattached on ; select-window -t %7 ; select-pane -t %7");
    const args = ttydArgs(4000, "%7", "work");
    expect(args.slice(0, 8)).toEqual(["ttyd", "-W", "-i", "127.0.0.1", "-p", "4000", "-b", "/term/7"]);
    expect(args.slice(-attachArgs("work", "%7").length)).toEqual(attachArgs("work", "%7"));
    expect(termPath("%12")).toBe("/term/12");
  });

  test("the ssh command runs the same attach on the remote, quoted so one shell word survives", () => {
    const s = sshInfo({ paneId: "%7", session: "my work" }, { host: "box.ts.net", user: "me", port: 22, tmuxTmpdir: "/run/user/1000" });
    expect(s.command).toBe(`ssh -t me@box.ts.net 'env TMUX_TMPDIR=/run/user/1000 tmux new-session -t '\\''my work'\\'' \\; set-option destroy-unattached on \\; select-window -t %7 \\; select-pane -t %7'`);
    expect(s.uri).toBe("ssh://me@box.ts.net");
  });

  test("a non-default port shows in both the command and the URI", () => {
    const s = sshInfo(pane, { host: "h", user: "u", port: 2222 });
    expect(s.command.startsWith("ssh -t -p 2222 u@h ")).toBe(true);
    expect(s.uri).toBe("ssh://u@h:2222");
  });
});

describe("Terminals", () => {
  const killed: string[] = [];
  const made: { args: string[]; exit: () => void }[] = [];
  let clock = 0;
  let nextPort = 5000;
  let readyFails = false;
  const make = (max = 2) =>
    new Terminals({
      launch: (args): Launched => {
        let exit!: () => void;
        const exited = new Promise<void>((r) => (exit = r));
        made.push({ args, exit });
        return { kill: () => killed.push(args[5]!), exited };
      },
      ready: async () => {
        if (readyFails) throw new Error("did not start");
      },
      freePort: async () => nextPort++,
      now: () => clock,
      idleMs: 1000,
      max,
    });
  afterEach(() => {
    killed.length = 0;
    made.length = 0;
    clock = 0;
    nextPort = 5000;
    readyFails = false;
  });

  test("opening a pane twice reuses its ttyd; another pane gets its own", async () => {
    const t = make();
    const a = await t.open(pane);
    expect((await t.open(pane)).port).toBe(a.port);
    expect((await t.open({ paneId: "%8", session: "work" })).port).not.toBe(a.port);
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
    expect(killed).toEqual(["5001"]);
    expect(t.get("7")).toBeDefined();
    expect(t.get("8")).toBeUndefined();
    t.closeAll();
  });

  test("a ttyd that never answers is killed and not kept", async () => {
    const t = make();
    readyFails = true;
    await expect(t.open(pane)).rejects.toThrow("did not start");
    expect(killed).toEqual(["5000"]);
    expect(t.get("7")).toBeUndefined();
  });

  test("a ttyd that exits is forgotten, so the next open starts a fresh one", async () => {
    const t = make();
    await t.open(pane);
    made[0]!.exit();
    await Bun.sleep(0);
    expect(t.get("7")).toBeUndefined();
    expect((await t.open(pane)).port).toBe(5001);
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
    expect(((await call("/api/panes/%257/ssh", null)) as Response).status).toBe(403);
  });

  test("a pane with no terminal open has nothing to proxy, and ids are checked", async () => {
    const auth = { headers: { authorization: "Bearer t" } };
    expect(((await call("/term/7/", "t", auth)) as Response).status).toBe(404);
    expect(((await call("/api/panes/nope/terminal", "t", { ...auth, method: "POST" })) as Response).status).toBe(400);
    expect(((await call("/api/panes/%257/terminal", "t", auth)) as Response).status).toBe(405); // GET on a POST route
  });
});
