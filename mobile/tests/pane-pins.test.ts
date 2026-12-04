import { afterEach, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { MAX_PANE_PINS, PanePinStore, paneKey } from "../pane-pins.ts";

const dirs: string[] = [];
const store = (): [PanePinStore, string] => {
  const dir = mkdtempSync(join(tmpdir(), "empi-panepins-"));
  dirs.push(dir);
  const file = join(dir, "pane-pins.json");
  return [new PanePinStore(file), file];
};
afterEach(() => dirs.splice(0).forEach((d) => rmSync(d, { recursive: true, force: true })));

const live = (...keys: string[]) => new Set(keys);

describe("pinned panes", () => {
  test("a pin survives a restart of the dashboard, and unpinning removes it", () => {
    const [a, file] = store();
    a.set("100%1", true, live("100%1"), 5);
    expect(new PanePinStore(file).pinnedAt("100%1")).toBe(5);
    a.set("100%1", false, live("100%1"));
    expect(new PanePinStore(file).pinnedAt("100%1")).toBeNull();
  });

  test("pinning again keeps the first time, so the order on the list does not change", () => {
    const [s] = store();
    s.set("1%1", true, live("1%1", "1%2"), 10);
    s.set("1%2", true, live("1%1", "1%2"), 20);
    s.set("1%1", true, live("1%1", "1%2"), 30);
    expect([s.pinnedAt("1%1"), s.pinnedAt("1%2")]).toEqual([10, 20]);
  });

  test("a pane is the same one only under the same tmux server", () => {
    expect(paneKey({ server: "100", paneId: "%3" })).not.toBe(paneKey({ server: "200", paneId: "%3" }));
  });

  test("pins of panes that are gone are dropped when the next one changes", () => {
    const [s, file] = store();
    s.set("1%1", true, live("1%1"), 1);
    s.set("1%2", true, live("1%2"), 2); // %1 is not live any more
    expect(s.pinnedAt("1%1")).toBeNull();
    expect(new PanePinStore(file).pinnedAt("1%2")).toBe(2);
  });

  test("there is a limit, and unpinning is always allowed", () => {
    const [s] = store();
    const keys = Array.from({ length: MAX_PANE_PINS + 1 }, (_, i) => `1%${i}`);
    const all = live(...keys);
    for (const k of keys.slice(0, MAX_PANE_PINS)) expect(s.set(k, true, all)).toBe(true);
    expect(s.set(keys[MAX_PANE_PINS]!, true, all)).toBe(false);
    expect(s.set(keys[0]!, false, all)).toBe(true);
    expect(s.set(keys[MAX_PANE_PINS]!, true, all)).toBe(true);
  });

  test("a damaged file is an empty list", () => {
    const [, file] = store();
    writeFileSync(file, "{not json");
    expect(new PanePinStore(file).pinnedAt("x")).toBeNull();
  });
});
