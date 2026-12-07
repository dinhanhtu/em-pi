import { afterAll, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { projectRoot } from "../routine-projects.ts";

const tmp = mkdtempSync(join(tmpdir(), "em-routine-projects-"));
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

describe("which project a terminal's folder belongs to", () => {
  test("the folder holding the .git above it, and none outside a repository", () => {
    mkdirSync(join(tmp, "repo", ".git"), { recursive: true });
    mkdirSync(join(tmp, "repo", "cms", "src"), { recursive: true });
    mkdirSync(join(tmp, "loose"), { recursive: true });
    expect(projectRoot(join(tmp, "repo"))).toBe(join(tmp, "repo"));
    expect(projectRoot(join(tmp, "repo", "cms", "src"))).toBe(join(tmp, "repo"));
    expect(projectRoot(join(tmp, "loose"))).toBeNull();
  });
});
