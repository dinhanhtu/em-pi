import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { withDirenv } from "../console-runs.ts";

const hasDirenv = Bun.spawnSync(["sh", "-c", "command -v direnv"]).exitCode === 0 || Bun.spawnSync(["test", "-x", "/run/current-system/sw/bin/direnv"]).exitCode === 0;

test("a folder without an .envrc runs the command as typed", () => {
  expect(withDirenv(mkdtempSync(join(tmpdir(), "denv-")), "echo hi")).toBe("echo hi");
});

test.skipIf(!hasDirenv)("a command in a folder under an .envrc loads direnv first", () => {
  const root = mkdtempSync(join(tmpdir(), "denv-"));
  writeFileSync(join(root, ".envrc"), "export X=1\n");
  mkdirSync(join(root, "sub"));
  const out = withDirenv(join(root, "sub"), "echo hi");
  expect(out).toContain("direnv export bash");
  expect(out.endsWith("echo hi")).toBe(true);
});
