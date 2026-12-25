import { afterAll, describe, expect, test } from "bun:test";
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ompModels, parseAgyModels, parseModels } from "../routine-models.ts";
import { handleRoutines } from "../routine-routes.ts";

const tmp = mkdtempSync(join(tmpdir(), "em-routine-models-"));
const savedOmp = process.env.EM_ROUTINE_OMP_BIN;
afterAll(() => {
  if (savedOmp === undefined) delete process.env.EM_ROUTINE_OMP_BIN;
  else process.env.EM_ROUTINE_OMP_BIN = savedOmp;
  rmSync(tmp, { recursive: true, force: true });
});

const OUT = JSON.stringify({ models: [{ kind: "chat", selector: "google/gemini-3" }, { kind: "chat", selector: "anthropic/claude-opus-5" }, { kind: "chat", selector: "google/gemini-3" }, { kind: "chat", selector: "amazon-bedrock/anthropic.claude-opus-4-5" }, { kind: "chat", selector: "bedrock/claude" }, { kind: "chat", selector: "bedrock-mantle/openai.gpt-5.5" }, { kind: "embedding", selector: "x/embed" }, { kind: "chat", selector: "--api-key=x" }, { kind: "chat" }] });

describe("the models omp offers", () => {
  test("chat models are listed once each, sorted; another kind, a repeat and a name that could be a flag are left out", () => {
    expect(parseModels(OUT)).toEqual(["anthropic/claude-opus-5", "google/gemini-3"]);
    expect(parseModels("garbage")).toBeNull();
    expect(parseModels("{}")).toBeNull();
  });

  test("the list is asked of omp once and served again from memory; a failing omp gives an empty list that is not kept", async () => {
    const bad = join(tmp, "omp-bad");
    writeFileSync(bad, "#!/bin/sh\nexit 1\n");
    const good = join(tmp, "omp-good");
    writeFileSync(good, `#!/bin/sh\necho x >> ${good}.count\ncat <<'EOF'\n${OUT}\nEOF\n`);
    chmodSync(bad, 0o755);
    chmodSync(good, 0o755);
    process.env.EM_ROUTINE_OMP_BIN = bad;
    expect(await ompModels()).toEqual([]);
    process.env.EM_ROUTINE_OMP_BIN = good;
    expect(await ompModels()).toHaveLength(2);
    const res = await handleRoutines(new Request("http://x/api/routines/models", { headers: { authorization: "Bearer t" } }), new URL("http://x/api/routines/models"), "t");
    expect(await res!.json()).toEqual({ ok: true, models: ["anthropic/claude-opus-5", "google/gemini-3"] });
    expect((await Bun.file(`${good}.count`).text()).trim().split("\n")).toHaveLength(1);
    const anon = await handleRoutines(new Request("http://x/api/routines/models"), new URL("http://x/api/routines/models"), "t");
    expect(anon!.status).toBe(401);
  });
});

describe("the models agy offers", () => {
  test("ids come back as agy/<id> once each; the progress line and a name that could be a flag are left out", () => {
    const raw = "Fetching available models...\ngemini-4-hydrogen-high\tGemini 4 Hydrogen (High)\ngemini-4-hydrogen-high\tagain\n--api-key=x\tbad\n";
    expect(parseAgyModels(raw)).toEqual(["agy/gemini-4-hydrogen-high"]);
    expect(parseAgyModels("")).toEqual([]);
  });
});
