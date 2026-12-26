import { describe, expect, test } from "bun:test";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { deviceLines, devicesKey, revokeOthersQuestion, setDevices, startDevices, type DeviceItem } from "../tui/devices.ts";
import type { Pane } from "../web/src/types.ts";
import { renderApp } from "../tui/render.ts";

const device = (id: string, over: Partial<DeviceItem> = {}): DeviceItem => ({ id, name: `Phone ${id}`, createdAt: Date.now() - 86_400_000, lastSeen: Date.now() - 120_000, current: false, ...over });

describe("Devices in the text client", () => {
  const make = (initial: DeviceItem[]) => {
    let list = initial;
    const calls: string[] = [];
    const api = new Api("http://x", null);
    api.get = (async (path: string) => (path === "/api/devices" ? { ok: true, devices: list } : { ok: true, gates: [], runs: [], sessions: [] })) as typeof api.get;
    api.post = (async () => ({ ok: true })) as typeof api.post;
    api.del = (async (path: string) => {
      calls.push(path);
      list = path === "/api/devices" ? list.filter((d) => d.current) : list.filter((d) => !path.endsWith(`/${d.id}`));
      return { ok: true };
    }) as typeof api.del;
    return { app: new App(api, () => ({ w: 100, h: 20 }), () => {}), calls };
  };
  const press = async (app: App, ...keys: string[]) => {
    for (const k of keys) {
      app.key(k);
      await Bun.sleep(5);
    }
  };
  const screen = (app: App) => renderApp(app).join("\n").replace(/\x1b\[[0-9;]*m/g, "");

  test("D lists the paired devices with when each was last seen, and marks this client's own", async () => {
    const { app } = make([device("a"), device("b", { current: true, name: "Laptop" })]);
    await press(app, "D");
    const text = screen(app);
    expect(text).toContain("Phone a");
    expect(text).toContain("last seen 2m ago");
    expect(text).toContain("this client");
  });

  test("the agents working now show under the devices with their strips, in any project, and an idle one adds nothing", () => {
    const at = (paneId: string, cwd: string, busy: boolean) => ({ paneId, cwd, agent: "omp", status: busy ? "working" : "idle", name: null, pinnedAt: null, lastChange: 0, busy, tool: busy ? { name: "bash", text: "run the tests" } : null, activity: [], subs: [], jobs: [] }) as unknown as Pane;
    const state = startDevices([device("a")]);
    const out = deviceLines(state, 20, 90, Date.now(), [at("%1", "/h/em-pi", true), at("%2", "/h/shop", true), at("%3", "/h/quiet", false)]).join("\n").replace(/\x1b\[[0-9;]*m/g, "");
    expect(out).toContain("Agents working now");
    expect(out).toContain("@em-pi");
    expect(out).toContain("@shop");
    expect(out).not.toContain("@quiet");
    expect(deviceLines(state, 20, 90, Date.now(), [at("%3", "/h/quiet", false)]).join("\n")).not.toContain("Agents working now");
  });

  test("x revokes the chosen device only after a yes, and the list shows what is left", async () => {
    const { app, calls } = make([device("a"), device("b")]);
    await press(app, "D", "j", "x");
    expect(screen(app)).toContain("Revoke Phone b?");
    await press(app, "n");
    expect(calls).toEqual([]);
    await press(app, "x", "y");
    expect(calls).toEqual(["/api/devices/b"]);
    expect(app.mode.k).toBe("devices");
    const text = screen(app);
    expect(text).toContain("Signed out Phone b.");
    expect(text).not.toContain("Phone b  ");
    expect(text).toContain("Phone a");
  });

  test("X signs out the others, asks with their count, and is not offered with nobody else paired", async () => {
    const some = [device("a"), device("b"), device("c", { current: true })];
    expect(revokeOthersQuestion(some)).toBe("Revoke the other 2 devices? They are signed out. (y/n)");
    expect(revokeOthersQuestion(some.slice(1))).toBe("Revoke the other device? It is signed out. (y/n)");
    const { app, calls } = make(some);
    await press(app, "D", "X", "y");
    expect(calls).toEqual(["/api/devices"]);
    expect(screen(app)).toContain("Phone");
    expect(screen(app)).not.toContain("Phone a");
    expect(devicesKey(startDevices([device("c", { current: true })]), "X")).toBeNull();
  });

  test("Enter never revokes, and the cursor stays on a row when the list gets shorter", () => {
    const s = startDevices([device("a"), device("b")]);
    expect(devicesKey(s, "enter")).toBeNull();
    devicesKey(s, "G");
    setDevices(s, [device("a")]);
    expect(s.sel).toBe(0);
  });

  test("with nobody paired it says so", async () => {
    const { app } = make([]);
    await press(app, "D");
    expect(screen(app)).toContain("No paired devices yet.");
  });
});
