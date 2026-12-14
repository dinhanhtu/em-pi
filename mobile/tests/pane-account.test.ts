import { afterAll, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { accountFor, readActive } from "../pane-account.ts";
import { parseQuota } from "../quota.ts";

const win = (r: number) => ({ remaining: r, resets_at: 1000 });
const snap = parseQuota({
  fetched_at: 5,
  claude: { account_id: "c-1", five_hour: win(71), seven_day: win(74) },
  agy: { five_hour: win(80), seven_day: win(60) },
  omp_extra: [{ account_id: "o-1", email: "me+team@x.io", five_hour: win(73), seven_day: win(48) }],
});

describe("accountFor", () => {
  test("an omp session pinned to an Anthropic account gets that account's numbers, not another's", () => {
    const a = accountFor("omp", { provider: "anthropic", accountId: "o-1", email: "me+team@x.io" }, snap);
    expect(a).toMatchObject({ agent: "omp", provider: "anthropic", account: "me+team@x.io" });
    expect(a.windows.map((w) => w.remaining)).toEqual([73, 48]);
    expect(accountFor("omp", { provider: "anthropic", accountId: "c-1", email: "" }, snap)).toMatchObject({ account: "Claude" });
  });
  test("an account missing from the cache, another provider, and no published account say so without numbers", () => {
    const unknown = accountFor("omp", { provider: "anthropic", accountId: "zzz", email: "who@x.io" }, snap);
    expect(unknown).toMatchObject({ account: "who@x.io", windows: [] });
    expect(unknown.note).toContain("not in the quota cache");
    const other = accountFor("omp", { provider: "openai-codex", accountId: "q", email: "" }, snap);
    expect(other.windows).toEqual([]);
    expect(other.note).toContain("openai-codex");
    expect(accountFor("omp", null, snap)).toMatchObject({ account: null, windows: [] });
  });
  test("Claude Code and agy use the one account the cache knows", () => {
    expect(accountFor("claude", null, snap).windows.map((w) => w.remaining)).toEqual([71, 74]);
    expect(accountFor("agy", null, snap)).toMatchObject({ account: "agy", fetchedAt: 5 });
    expect(accountFor("claude", null, { fetchedAt: null, providers: [] })).toMatchObject({ account: null, windows: [] });
  });
});

describe("accountFor with what omp said when asked", () => {
  const ask = (account: string | null, provider = "anthropic") => ({ provider, account, at: 1 });
  const two = parseQuota({ fetched_at: 5, claude: { account_id: "c-1", five_hour: win(71), seven_day: win(74) }, omp_extra: [{ account_id: "o-1", email: "me+team@x.io", five_hour: win(73), seven_day: win(48) }] });

  test("an omp account is matched by its email, whatever organisation follows it", () => {
    const a = accountFor("omp", null, two, null, ask("me+team@x.io (Team Org)"));
    expect(a).toMatchObject({ provider: "anthropic", account: "me+team@x.io (Team Org)" });
    expect(a.windows.map((w) => w.remaining)).toEqual([73, 48]);
    expect(a.note).toBeUndefined();
  });
  test("an account id as the label matches too", () => {
    expect(accountFor("omp", null, two, null, ask("o-1")).windows.map((w) => w.remaining)).toEqual([73, 48]);
  });
  test("the Claude account is what is left when every omp account was ruled out, and it says so", () => {
    const a = accountFor("omp", null, two, null, ask("me@x.io"));
    expect(a.windows.map((w) => w.remaining)).toEqual([71, 74]);
    expect(a.note).toContain("taken to be the Claude account");
  });
  test("an omp account with no email cannot be ruled out, so nothing is guessed", () => {
    const blind = parseQuota({ fetched_at: 5, claude: { account_id: "c-1", five_hour: win(71), seven_day: win(74) }, omp_extra: [{ account_id: "o-1", five_hour: win(73), seven_day: win(48) }] });
    const a = accountFor("omp", null, blind, null, ask("me@x.io"));
    expect(a.windows).toEqual([]);
    expect(a.note).toContain("not in the quota cache");
  });
  test("another provider and no signed-in account carry no numbers; a published account wins over an answer", () => {
    expect(accountFor("omp", null, two, null, ask("q@x.io", "openai codex"))).toMatchObject({ windows: [], note: "No quota is tracked for openai codex." });
    expect(accountFor("omp", null, two, null, ask(null)).note).toContain("no signed-in anthropic account");
    expect(accountFor("omp", { provider: "anthropic", accountId: "o-1", email: "me+team@x.io" }, two, null, ask("other@x.io")).account).toBe("me+team@x.io");
  });
});

describe("readActive", () => {
  const dir = mkdtempSync(join(tmpdir(), "active-"));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));
  test("reads the file for a pane while its omp is alive, and nothing once it is gone or damaged", () => {
    writeFileSync(join(dir, "23.json"), JSON.stringify({ pid: process.pid, provider: "anthropic", account_id: "o-1", email: "a@b.c" }));
    expect(readActive("%23", dir)).toEqual({ provider: "anthropic", accountId: "o-1", email: "a@b.c" });
    writeFileSync(join(dir, "24.json"), JSON.stringify({ pid: 2 ** 22 + 12345, provider: "anthropic" }));
    expect(readActive("%24", dir)).toBeNull();
    writeFileSync(join(dir, "25.json"), "{");
    expect(readActive("%25", dir)).toBeNull();
    expect(readActive("%26", dir)).toBeNull();
  });
});

import { lastModelProvider } from "../omp-model.ts";
describe("an omp that has not published its account", () => {
  const two = snap;
  test("several Anthropic accounts: lists each with its numbers and says to restart", () => {
    const a = accountFor("omp", null, two, "anthropic");
    expect(a.account).toBeNull();
    expect(a.candidates?.map((c) => c.label)).toEqual(["Claude", "omp team"]);
    expect(a.candidates?.[1]?.windows.map((w) => w.remaining)).toEqual([73, 48]);
    expect(a.note).toContain("Restart omp");
  });
  test("a single account is shown as the account, with the reason", () => {
    const one = parseQuota({ fetched_at: 5, omp_extra: [{ account_id: "o-1", email: "me+team@x.io", five_hour: win(73), seven_day: win(48) }] });
    const a = accountFor("omp", null, one, "anthropic");
    expect(a).toMatchObject({ account: "omp team", provider: "anthropic" });
    expect(a.windows).toHaveLength(2);
    expect(a.note).toContain("only Anthropic account");
  });
  test("another provider gets no quota and no guess", () => {
    expect(accountFor("omp", null, two, "amazon-bedrock")).toMatchObject({ provider: "amazon-bedrock", windows: [], account: null });
    expect(accountFor("omp", null, two, "amazon-bedrock").candidates).toBeUndefined();
  });
});

describe("lastModelProvider", () => {
  const dir = mkdtempSync(join(tmpdir(), "model-"));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));
  test("the provider of the last model change, skipping damaged lines; null when there is none", () => {
    const f = join(dir, "s.jsonl");
    writeFileSync(f, ['{"type":"model_change","model":"amazon-bedrock/x"}', '{"type":"message"}', '{"type":"model_change","model":"anthropic/claude-sonnet-5-5"}', '{"type":"model_change","model":'].join("\n"));
    expect(lastModelProvider(f)).toBe("anthropic");
    writeFileSync(f, '{"type":"message"}\n');
    expect(lastModelProvider(f)).toBeNull();
    expect(lastModelProvider(join(dir, "missing.jsonl"))).toBeNull();
  });
});

describe("lastModelProvider on a long log", () => {
  const dir = mkdtempSync(join(tmpdir(), "model-big-"));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));
  test("the provider that answered last wins over an older model change, and a quoted pattern is not an answer", () => {
    const f = join(dir, "answered.jsonl");
    writeFileSync(f, ['{"type":"model_change","model":"amazon-bedrock/x"}', '{"type":"message","message":{"role":"assistant","api":"anthropic-messages","provider":"anthropic","model":"claude"}}', '{"type":"message","message":{"role":"tool","content":"\\"provider\\":\\"openai\\",\\"model\\":\\"y"}}'].join("\n"));
    expect(lastModelProvider(f)).toBe("anthropic");
  });
  test("a model change after the last answer wins, so a switch shows before the new model has answered", () => {
    const f = join(dir, "switched.jsonl");
    writeFileSync(f, ['{"type":"message","message":{"role":"assistant","provider":"anthropic","model":"claude"}}', '{"type":"model_change","model":"openai-codex/gpt-5"}'].join("\n"));
    expect(lastModelProvider(f)).toBe("openai-codex");
    writeFileSync(f, ['{"type":"model_change","model":"openai-codex/gpt-5"}', '{"type":"message","message":{"role":"assistant","provider":"openai-codex","model":"gpt"}}', '{"type":"model_change","model":"anthropic/claude-sonnet-5-5"}', '{"type":"model_change","model":'].join("\n"));
    expect(lastModelProvider(f)).toBe("anthropic");
  });
  test("finds a model change further back than one chunk, and sees a newer one appended later", async () => {
    const f = join(dir, "big.jsonl");
    const filler = (`{"type":"message","text":"${"x".repeat(900)}"}\n`).repeat(6000); // about 5.4 MB
    writeFileSync(f, `{"type":"model_change","model":"anthropic/a"}\n${filler}`);
    expect(lastModelProvider(f)).toBe("anthropic");
    const { appendFileSync } = await import("node:fs");
    appendFileSync(f, '{"type":"model_change","model":"amazon-bedrock/b"}\n');
    expect(lastModelProvider(f)).toBe("amazon-bedrock");
    appendFileSync(f, '{"type":"message"}\n');
    expect(lastModelProvider(f)).toBe("amazon-bedrock");
  });
});
