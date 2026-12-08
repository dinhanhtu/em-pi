import { describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { routineSessions, withRoutineName } from "../routine-session-names.ts";

const OMP = "0199aaaa-1111-7000-8000-000000000001";
const AGY_EM = "0199bbbb-2222-7000-8000-000000000002";
const AGY_CONV = "0199cccc-3333-7000-8000-000000000003";

function rig() {
  const dir = mkdtempSync(join(tmpdir(), "rsn-"));
  mkdirSync(join(dir, "runs", "em-pi-features"), { recursive: true });
  writeFileSync(join(dir, "runs", "em-pi-features", "k1.json"), JSON.stringify({ steps: { implement: { session: OMP }, commit: { session: AGY_EM }, gate: {} } }));
  writeFileSync(join(dir, "runs", "em-pi-features", "k2.json"), "{broken");
  const ledger = join(dir, "ledger.jsonl");
  writeFileSync(ledger, `${JSON.stringify({ at: 1, session: AGY_EM, conversation: AGY_CONV })}\n${JSON.stringify({ at: 2, session: "unknown", conversation: "x" })}\n{half`);
  return { dir, ledger };
}

describe("a routine's sessions in the Sessions list", () => {
  test("a session the routine's steps were given, and an agy conversation the ledger ties to one, are named after the routine", () => {
    const { dir, ledger } = rig();
    const map = routineSessions(dir, ledger, Date.now() + 1e9);
    expect(map.get(OMP)).toBe("em-pi-features");
    expect(map.get(AGY_EM)).toBe("em-pi-features");
    expect(map.get(AGY_CONV)).toBe("em-pi-features");
    expect(map.has("x")).toBe(false);
  });

  test("the title gets the routine in front once; any other session, or a row without a title, is left as it is", () => {
    const map = new Map([[OMP, "em-pi-features"]]);
    const named: Record<string, unknown> = withRoutineName({ id: OMP, title: "CMPT: update", updated: 5 }, map);
    expect(named).toEqual({ id: OMP, title: "[em-pi-features] CMPT: update", updated: 5, routine: "em-pi-features" });
    expect(withRoutineName({ id: OMP, title: "[em-pi-features] CMPT: update" }, map).title).toBe("[em-pi-features] CMPT: update");
    expect(withRoutineName({ id: "mine", title: "mine" }, map).title).toBe("mine");
    expect(withRoutineName({ id: OMP }, map)).toEqual({ id: OMP });
  });

  test("no routines and no ledger gives an empty map", () => {
    expect(routineSessions(join(tmpdir(), "no-such-state"), join(tmpdir(), "no-such-ledger"), Date.now() + 2e9).size).toBe(0);
  });
});
