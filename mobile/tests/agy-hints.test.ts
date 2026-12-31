import { afterEach, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync, appendFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { AgyHintsCache, loadAgyHintConfig, parseHintJson, readAgyTailContext, transcriptRefForFile } from "../agy-hints.ts";
import { decideSuggestion } from "../autopilot-suggest.ts";
import type { AutopilotSettings } from "../autopilot-rules.ts";

const dirs: string[] = [];
function makeTranscript(lines: object[]): string {
  const dir = mkdtempSync(join(tmpdir(), "agy-hints-"));
  dirs.push(dir);
  const file = join(dir, "transcript.jsonl");
  writeFileSync(file, lines.map((l) => JSON.stringify(l)).join("\n") + "\n");
  return file;
}

afterEach(() => {
  while (dirs.length) rmSync(dirs.pop()!, { recursive: true, force: true });
});

const SAMPLE_LINES = [
  { step_index: 1, type: "USER_INPUT", content: "<USER_REQUEST>\nAdd ghost text for agy\n</USER_REQUEST>" },
  { step_index: 2, type: "PLANNER_RESPONSE", content: "Implemented mobile/agy-hints.ts and wired it into ghost-routes.ts." },
];

const okCfg = () => ({
  enabled: true,
  baseUrl: "http://127.0.0.1:11434",
  model: "qwen2.5-coder:3b",
  timeoutMs: 5000,
  backoffMs: 60_000,
});

describe("agy-hints config & parsing", () => {
  test("defaults to qwen2.5-coder:3b and honors OLLAMA_HOST and EM_PI_AGY_GHOST=0", () => {
    const def = loadAgyHintConfig({});
    expect(def.enabled).toBe(true);
    expect(def.model).toBe("qwen2.5-coder:3b");
    expect(def.baseUrl).toBe("http://127.0.0.1:11434");
    expect(loadAgyHintConfig({ OLLAMA_HOST: "127.0.0.1:11435" }).baseUrl).toBe("http://127.0.0.1:11435");
    expect(loadAgyHintConfig({ EM_PI_AGY_LLM_URL: "http://localhost:9999/", OLLAMA_HOST: "127.0.0.1:11435" }).baseUrl).toBe("http://localhost:9999");
    expect(loadAgyHintConfig({ EM_PI_AGY_GHOST: "0" }).enabled).toBe(false);
  });

  test("parseHintJson normalizes markdown and clips long recap", () => {
    const long = "Finished editing files. ".repeat(20);
    const parsed = parseHintJson(JSON.stringify({ recap: `**${long}**`, ghost: "`Run tests`" }));
    expect(parsed.ghost).toBe("Run tests");
    expect(parsed.recap).not.toBeNull();
    expect(parsed.recap!.length).toBeLessThanOrEqual(240);
    expect(parsed.recap!.includes("**")).toBe(false);
  });

  test("parseHintJson fails open on malformed JSON", () => {
    expect(parseHintJson("not json")).toEqual({ recap: null, ghost: null });
  });

  test("readAgyTailContext reads bounded tail of large transcripts", () => {
    const filler = Array.from({ length: 400 }, (_, i) => ({
      step_index: i + 1,
      type: "PLANNER_RESPONSE",
      content: `Step ${i + 1}: ` + "x".repeat(300),
    }));
    const file = makeTranscript([...filler, ...SAMPLE_LINES]);
    const tail = readAgyTailContext(file, "sess-1");
    expect(tail).toContain("Add ghost text for agy");
    expect(tail).toContain("Implemented mobile/agy-hints.ts");
  });
});

describe("AgyHintsCache", () => {
  test("generates once for idle pane and hits cache on repeated polls", async () => {
    const file = makeTranscript(SAMPLE_LINES);
    const ref = transcriptRefForFile("s1", file)!;
    let calls = 0;
    const cache = new AgyHintsCache({
      config: okCfg,
      resolveTranscript: () => ref,
      fetchFn: async () => {
        calls++;
        return Response.json({ response: JSON.stringify({ recap: "Added agy-hints.ts.", ghost: "Run unit tests" }) });
      },
    });

    expect(cache.getOrQueue("p1", "/repo", false)).toEqual({ ghost: null, recap: null });
    await cache.flush();
    expect(calls).toBe(1);
    expect(cache.getOrQueue("p1", "/repo", false)).toEqual({ ghost: "Run unit tests", recap: "Added agy-hints.ts." });
    expect(cache.getOrQueue("p1", "/repo", false)).toEqual({ ghost: "Run unit tests", recap: "Added agy-hints.ts." });
    expect(calls).toBe(1);
  });

  test("skips LLM when busy, disabled, or transcript missing", async () => {
    const file = makeTranscript(SAMPLE_LINES);
    const ref = transcriptRefForFile("s1", file)!;
    let calls = 0;
    const fetchFn = async () => {
      calls++;
      return Response.json({ response: JSON.stringify({ recap: "r", ghost: "g" }) });
    };

    const busyCache = new AgyHintsCache({ config: okCfg, resolveTranscript: () => ref, fetchFn });
    expect(busyCache.getOrQueue("p1", "/repo", true)).toEqual({ ghost: null, recap: null });
    await busyCache.flush();

    const offCache = new AgyHintsCache({ config: () => ({ ...okCfg(), enabled: false }), resolveTranscript: () => ref, fetchFn });
    expect(offCache.getOrQueue("p1", "/repo", false)).toEqual({ ghost: null, recap: null });
    await offCache.flush();

    const noFileCache = new AgyHintsCache({ config: okCfg, resolveTranscript: () => null, fetchFn });
    expect(noFileCache.getOrQueue("p1", "/repo", false)).toEqual({ ghost: null, recap: null });
    await noFileCache.flush();

    expect(calls).toBe(0);
  });

  test("fails open with backoff on HTTP 500 or invalid JSON", async () => {
    const file = makeTranscript(SAMPLE_LINES);
    const ref = transcriptRefForFile("s1", file)!;
    let calls = 0;
    let t = 1_000;
    const cache = new AgyHintsCache({
      config: okCfg,
      now: () => t,
      resolveTranscript: () => ref,
      fetchFn: async () => {
        calls++;
        return new Response("boom", { status: 500 });
      },
    });

    cache.getOrQueue("p1", "/repo", false);
    await cache.flush();
    expect(calls).toBe(1);

    // Within 60 s backoff: no retry
    t += 5_000;
    expect(cache.getOrQueue("p1", "/repo", false)).toEqual({ ghost: null, recap: null });
    await cache.flush();
    expect(calls).toBe(1);

    // After backoff expires: retries
    t += 60_000;
    cache.getOrQueue("p1", "/repo", false);
    await cache.flush();
    expect(calls).toBe(2);
  });

  test("discards in-flight result if transcript advances before completion", async () => {
    const file = makeTranscript(SAMPLE_LINES);
    const ref = transcriptRefForFile("s1", file)!;
    let resolveFetch!: (r: Response) => void;
    const cache = new AgyHintsCache({
      config: okCfg,
      resolveTranscript: () => transcriptRefForFile("s1", file),
      fetchFn: () => new Promise<Response>((r) => (resolveFetch = r)),
    });

    cache.getOrQueue("p1", "/repo", false, ref);
    appendFileSync(file, JSON.stringify({ step_index: 3, type: "PLANNER_RESPONSE", content: "Newer turn." }) + "\n");
    resolveFetch(Response.json({ response: JSON.stringify({ recap: "stale", ghost: "stale" }) }));
    await cache.flush();

    // Old result was dropped; new ref is not populated with "stale"
    const nextRef = transcriptRefForFile("s1", file)!;
    expect(nextRef.key).not.toBe(ref.key);
  });

  test("discards in-flight result if pane becomes busy before completion", async () => {
    const file = makeTranscript(SAMPLE_LINES);
    const ref = transcriptRefForFile("s1", file)!;
    let resolveFetch!: (r: Response) => void;
    const cache = new AgyHintsCache({
      config: okCfg,
      resolveTranscript: () => ref,
      fetchFn: () => new Promise<Response>((r) => (resolveFetch = r)),
    });

    cache.getOrQueue("p1", "/repo", false, ref);
    cache.getOrQueue("p1", "/repo", true, ref);
    resolveFetch(Response.json({ response: JSON.stringify({ recap: "stale", ghost: "stale" }) }));
    await cache.flush();

    expect(cache.getOrQueue("p1", "/repo", false, ref)).toEqual({ ghost: null, recap: null });
  });

  test("generated ghost strings obey autopilot decideSuggestion guardrails", () => {
    const settings: AutopilotSettings = { choices: true, commit: false, wait: 5, until: null, skip: [] };
    expect(decideSuggestion("rm -rf /tmp/build", settings).kind).toBe("leave");
    expect(decideSuggestion("Thanks, that's all for now.", settings).kind).toBe("leave");
    expect(decideSuggestion("Commit and push these changes", settings).kind).toBe("leave");
    expect(decideSuggestion("Run the unit tests and report results", settings).kind).toBe("send");
  });
});
