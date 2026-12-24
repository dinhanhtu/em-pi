import { describe, expect, test } from "bun:test";
import { LagWatch } from "../loop-lag.ts";

const T0 = Date.UTC(2026, 11, 24, 8, 33, 0);

describe("LagWatch", () => {
  const make = () => {
    const lines: string[] = [];
    return { lines, w: new LagWatch(T0, (l) => lines.push(l)) };
  };

  test("ticks on time say nothing", () => {
    const { w, lines } = make();
    for (let i = 1; i <= 8; i++) w.tick(T0 + i * 250);
    expect(lines).toEqual([]);
  });

  test("a tick that comes seconds late reports the stall and the requests that began in or just before it", () => {
    const { w, lines } = make();
    w.tick(T0 + 250);
    w.note("GET /api/old", T0 + 10); // long before: not the lead
    w.note("GET /api/monitor", T0 + 300); // the last one begun before the stall
    w.note("POST /api/panes/x/send", T0 + 1500);
    w.tick(T0 + 250 + 250 + 4000);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain("loop stalled 4000ms");
    expect(lines[0]).toContain("GET /api/monitor (-0.2s)");
    expect(lines[0]).toContain("POST /api/panes/x/send (1.0s)");
    expect(lines[0]).not.toContain("/api/old");
  });

  test("a stall under the limit is not reported, and the next one is measured from the late tick", () => {
    const { w, lines } = make();
    w.tick(T0 + 250 + 900);
    expect(lines).toEqual([]);
    w.tick(T0 + 250 + 900 + 250 + 2000);
    expect(lines[0]).toContain("loop stalled 2000ms");
    expect(lines[0]).toContain("requests begun in or just before it: none");
  });

  test("a stall with many requests names a few and counts the rest", () => {
    const { w, lines } = make();
    for (let i = 0; i < 10; i++) w.note(`GET /r${i}`, T0 + 300 + i);
    w.tick(T0 + 250 + 3000);
    expect(lines[0]).toContain("GET /r5");
    expect(lines[0]).not.toContain("GET /r6");
    expect(lines[0]).toContain("and 4 more");
  });
});
