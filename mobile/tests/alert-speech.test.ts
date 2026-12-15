import { describe, expect, test } from "bun:test";
import { alertVoiceOn, spokenAlert } from "../web/src/alertSpeech.ts";

describe("spokenAlert", () => {
  test("reads a needs-you notification as title then body", () => {
    expect(spokenAlert({ tag: "finish-%3", kind: "needs", title: "omp needs you \u00b7 koufu", body: "Push the fix to main?" })).toBe("omp needs you, koufu. Push the fix to main?");
  });
  test("a finished or idle agent is not read, only one that needs you", () => {
    expect(spokenAlert({ tag: "finish-%3", kind: "finish", title: "omp finished \u00b7 em", body: "Done." })).toBeNull();
    expect(spokenAlert({ tag: "finish-%3", kind: "idle", title: "omp looks idle \u00b7 em", body: "Done." })).toBeNull();
    expect(spokenAlert({ tag: "finish-%3", title: "omp finished \u00b7 em", body: "Done." })).toBeNull();
  });
  test("ignores notifications that are not an agent waiting", () => {
    expect(spokenAlert({ tag: "quota-claude", title: "Quota", body: "80% used" })).toBeNull();
    expect(spokenAlert({ title: "no tag" })).toBeNull();
    expect(spokenAlert(null)).toBeNull();
  });
  test("drops a body that is only a prompt or a placeholder, but keeps the title", () => {
    expect(spokenAlert({ tag: "finish-%1", kind: "needs", title: "claude needs you \u00b7 em", body: "$ " })).toBe("claude needs you, em.");
    expect(spokenAlert({ tag: "finish-%1", kind: "needs", title: "omp needs you \u00b7 em", body: "(waiting for input)" })).toBe("omp needs you, em.");
  });
  test("strips terminal escapes and emoji and caps the length at a word", () => {
    expect(spokenAlert({ tag: "finish-%1", kind: "needs", title: "\u2705 Done", body: "\x1b[32mTests pass\x1b[0m" })).toBe("Done. Tests pass.");
    const long = spokenAlert({ tag: "finish-%1", kind: "needs", title: "t", body: "word ".repeat(200) })!;
    expect(long.length).toBeLessThanOrEqual(301);
    expect(long.endsWith("\u2026")).toBe(true);
  });
});

describe("alertVoiceOn", () => {
  const g = globalThis as { localStorage?: unknown };
  const store = (v: string | null) => { g.localStorage = { getItem: () => v }; };
  test("alerts are read until a device switches them off", () => {
    store(null);
    expect(alertVoiceOn()).toBe(true);
    store("0");
    expect(alertVoiceOn()).toBe(false);
    store("1");
    expect(alertVoiceOn()).toBe(true);
    delete g.localStorage;
  });
});
