import { afterAll, describe, expect, test } from "bun:test";
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseKnown } from "../routine-known.ts";
import { handleRoutines } from "../routine-routes.ts";

const tmp = mkdtempSync(join(tmpdir(), "em-routine-option-"));
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

const LIST = JSON.stringify({
  routines: [{ name: "daily", steps: 1, options: { model: { label: "Model", choices: ["opus", "sonnet"], default: "opus", value: "sonnet" }, empty: { choices: [], default: "x", value: "x" }, odd: { choices: ["a"], default: "a", value: "gone" } } }, { name: "plain", steps: 1, options: {} }, { name: "flaky", steps: 1, options: { model: { choices: ["ok", "boom"], default: "ok", value: "ok" } } }],
  errors: [],
  projects: [],
});

// A fake `em`: `routine list` prints the list, `routine option` records its arguments (and fails for the value "boom").
let n = 0;
const fakeEm = () => {
  const bin = join(tmp, `em${n++}`);
  writeFileSync(bin, `#!/bin/sh\nif [ "$2" = list ]; then cat <<'EOF'\n${LIST}\nEOF\nexit 0; fi\necho "$@" >> ${bin}.calls\ncase "$4" in *=boom) echo "refused by em" >&2; exit 1;; esac\n`);
  chmodSync(bin, 0o755);
  return bin;
};
const post = (path: string, body: unknown) => handleRoutines(new Request(`http://x${path}`, { method: "POST", headers: { authorization: "Bearer t", "content-type": "application/json" }, body: JSON.stringify(body) }), new URL(`http://x${path}`), "t");
const calls = async (bin: string) => { try { return await Bun.file(`${bin}.calls`).text(); } catch { return ""; } };

describe("routine options on the phone", () => {
  test("options are read with their value; one with no choices is dropped and a stale value falls back to the default", () => {
    const k = parseKnown(LIST)!;
    expect(k.routines[0]!.options).toEqual([
      { key: "model", label: "Model", choices: ["opus", "sonnet"], default: "opus", value: "sonnet" },
      { key: "odd", label: "odd", choices: ["a"], default: "a", value: "a" },
    ]);
    expect(k.routines[1]!.options).toEqual([]);
  });

  test("a pick that is one of the choices reaches `em routine option`; anything else never does", async () => {
    const bin = fakeEm();
    process.env.EM_ROUTINE_BIN = bin;
    expect((await post("/api/routines/daily/option", { key: "model", value: "opus" }))!.status).toBe(200);
    expect((await calls(bin)).trim()).toBe("routine option daily model=opus");
    for (const [path, body, status] of [["/api/routines/daily/option", { key: "model", value: "gpt" }, 400], ["/api/routines/daily/option", { key: "nope", value: "opus" }, 404], ["/api/routines/plain/option", { key: "model", value: "opus" }, 404], ["/api/routines/daily/option", { key: "model" }, 400], ["/api/routines/..%2Fx/option", { key: "model", value: "opus" }, 400]] as const) {
      expect((await post(path, body))!.status).toBe(status);
    }
    expect((await calls(bin)).trim().split("\n")).toHaveLength(1);
  });

  test("a refusal from em is shown as it is said", async () => {
    process.env.EM_ROUTINE_BIN = fakeEm();
    const res = await post("/api/routines/flaky/option", { key: "model", value: "boom" });
    expect(res!.status).toBe(500);
    expect(await res!.json()).toEqual({ ok: false, error: "refused by em" });
  });
});
