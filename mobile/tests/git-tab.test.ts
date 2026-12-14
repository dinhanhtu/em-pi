import { describe, expect, test } from "bun:test";
import { parseGitTab, toggleGitTab } from "../web/src/gitTab.ts";

describe("parseGitTab", () => {
  test("keeps the three known tabs", () => {
    expect(["changes", "history", "docs"].map(parseGitTab)).toEqual(["changes", "history", "docs"]);
  });

  test("an unknown or empty stored value opens Changes", () => {
    expect(parseGitTab("")).toBe("changes");
    expect(parseGitTab("branches")).toBe("changes");
  });
});

describe("toggleGitTab", () => {
  test("pressing a closed tab opens it, even from the other tab", () => {
    expect(toggleGitTab("changes", "history")).toBe("history");
    expect(toggleGitTab("docs", "history")).toBe("history");
    expect(toggleGitTab("history", "docs")).toBe("docs");
  });

  test("pressing the open tab goes back to Changes", () => {
    expect(toggleGitTab("history", "history")).toBe("changes");
    expect(toggleGitTab("docs", "docs")).toBe("changes");
  });
});
