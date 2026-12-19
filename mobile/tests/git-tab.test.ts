import { describe, expect, test } from "bun:test";
import { parseGitTab } from "../web/src/gitTab.ts";

describe("parseGitTab", () => {
  test("keeps the three known tabs", () => {
    expect(["changes", "history", "docs"].map(parseGitTab)).toEqual(["changes", "history", "docs"]);
  });

  test("an unknown or empty stored value opens Changes", () => {
    expect(parseGitTab("")).toBe("changes");
    expect(parseGitTab("branches")).toBe("changes");
  });
});
