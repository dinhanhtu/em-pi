import { describe, expect, test } from "bun:test";
import { recentSubs } from "../pane-subagents.ts";

const MIN = 60_000;
const now = 100 * MIN;
const sub = (id: string, parent: string | null, ago: number) => ({ id, name: id, parent, working: false, mtime: now - ago });

describe("recentSubs", () => {
  test("keeps who spawned whom and marks only a sub-agent that wrote seconds ago as working", () => {
    const out = recentSubs([sub("a", null, 5 * MIN), sub("b", "a", 5_000)], now);
    expect(out).toEqual([
      { id: "a", name: "a", parent: null, working: false },
      { id: "b", name: "b", parent: "a", working: true },
    ]);
  });
  test("one older than the strip's window is dropped, and a child whose spawner was dropped hangs from the agent", () => {
    const out = recentSubs([sub("old", null, 40 * MIN), sub("kid", "old", MIN)], now);
    expect(out).toEqual([{ id: "kid", name: "kid", parent: null, working: false }]);
  });
  test("only the newest twelve are kept", () => {
    const all = Array.from({ length: 15 }, (_, i) => sub(`s${i}`, null, (15 - i) * 1000));
    const out = recentSubs(all, now);
    expect(out).toHaveLength(12);
    expect(out[0]!.id).toBe("s3");
  });
});
