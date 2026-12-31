import { describe, expect, test } from "bun:test";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { renderApp } from "../tui/render.ts";
import { systemNotice } from "../tui/system-low.ts";

const fine = {
  battery: { percent: 90, status: "Discharging", minutesLeft: 300 },
  cpu: { percent: 10, cores: 8, load1: 0.5 },
  memory: { totalBytes: 16e9, usedBytes: 4e9, swapUsedBytes: 0 },
  disk: { path: "/", totalBytes: 500e9, freeBytes: 300e9 },
};

describe("Low host figures in the text client", () => {
  test("names only what the phone's strip would colour amber or red", () => {
    expect(systemNotice(fine)).toBe("");
    const low = { ...fine, battery: { ...fine.battery, percent: 12 }, disk: { ...fine.disk, freeBytes: 20e9 } };
    expect(systemNotice(low)).toBe("This computer low: battery 12% · disk 18.6 GB free");
  });

  test("a battery that is charging never reads low", () => {
    expect(systemNotice({ ...fine, battery: { percent: 5, status: "Charging", minutesLeft: null } })).toBe("");
  });

  test("a missing answer or missing parts say nothing", () => {
    expect(systemNotice(undefined)).toBe("");
    expect(systemNotice({})).toBe("");
    expect(systemNotice({ cpu: { percent: 97, cores: 4, load1: null } })).toBe("This computer low: CPU 97%");
  });

  const make = (system: unknown) => {
    const api = new Api("http://x", null);
    api.get = (async (path: string) => {
      if (path === "/api/system") {
        if (system === "fail") throw new Error("down");
        return system;
      }
      return path === "/api/panes" ? [] : { ok: true, gates: [], runs: [] };
    }) as typeof api.get;
    return new App(api, () => ({ w: 120, h: 20 }), () => {});
  };
  const screen = (app: App) => renderApp(app).join("\n").replace(/\x1b\[[0-9;]*m/g, "");

  test("the header shows it while low and drops it once the figures recover", async () => {
    const app = make({ ...fine, disk: { ...fine.disk, freeBytes: 20e9 } });
    await app.poll();
    expect(screen(app)).toContain("This computer low: disk 18.6 GB free");
    const api = app.api as Api;
    const get = api.get.bind(api);
    api.get = (async (path: string) => (path === "/api/system" ? fine : get(path))) as typeof api.get;
    await app.poll();
    expect(screen(app)).not.toContain("This computer low");
  });

  test("a failed read keeps the header as it was", async () => {
    const app = make("fail");
    await app.poll();
    expect(screen(app)).not.toContain("This computer low");
  });
});
