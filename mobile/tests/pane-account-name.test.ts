import { afterAll, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { accountName } from "../pane-account-name.ts";
import type { QuotaSnapshot } from "../quota.ts";

const snap = (...providers: QuotaSnapshot["providers"]): QuotaSnapshot => ({ fetchedAt: 1, providers });
const claude = { id: "claude", label: "me@claude.test", windows: [] };
const omp = (n: number, email: string) => ({ id: `omp-${n}`, label: email, email, accountId: `acc-${n}`, windows: [] });

describe("accountName", () => {
  const dir = mkdtempSync(join(tmpdir(), "acct-name-"));
  const before = process.env.MOBILE_OMP_ACTIVE_DIR;
  process.env.MOBILE_OMP_ACTIVE_DIR = dir;
  afterAll(() => {
    if (before === undefined) delete process.env.MOBILE_OMP_ACTIVE_DIR;
    else process.env.MOBILE_OMP_ACTIVE_DIR = before;
    rmSync(dir, { recursive: true, force: true });
  });

  test("Claude Code is the one Claude account in the quota cache", () => {
    expect(accountName("claude", "%1", null, snap(claude, omp(1, "a@x.test")))).toBe("me@claude.test");
    expect(accountName("claude", "%1", null, snap())).toBeNull();
  });
  test("an omp that published its account is named by the email it published", () => {
    writeFileSync(join(dir, "31.json"), JSON.stringify({ pid: process.pid, provider: "anthropic", account_id: "acc-2", email: "b@x.test" }));
    expect(accountName("omp", "%31", null, snap(omp(1, "a@x.test"), omp(2, "b@x.test")))).toBe("b@x.test");
  });
  test("an omp that published nothing, with two Anthropic accounts to choose from, has no name", () => {
    expect(accountName("omp", "%32", null, snap(omp(1, "a@x.test"), omp(2, "b@x.test")))).toBeNull();
  });
});
