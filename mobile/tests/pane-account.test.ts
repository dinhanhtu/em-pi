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
