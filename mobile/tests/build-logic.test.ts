import { describe, expect, test } from "bun:test";
import { bundleOf, isNewBuild, reloadsQuietly } from "../web/src/buildLogic.ts";

const page = (name: string) => `<head><script type="module" crossorigin src="/assets/${name}"></script><link rel="stylesheet" href="/assets/index-AAA.css"></head>`;

describe("bundleOf", () => {
  test("names the main script, not the stylesheet", () => {
    expect(bundleOf(page("index-Ab1_-9.js"))).toBe("/assets/index-Ab1_-9.js");
  });
  test("is null for a page without one", () => {
    expect(bundleOf("<html>Sign in</html>")).toBeNull();
  });
});

describe("isNewBuild", () => {
  test("a different bundle is new", () => {
    expect(isNewBuild("/assets/index-a.js", "/assets/index-b.js")).toBe(true);
  });
  test("the same bundle is not", () => {
    expect(isNewBuild("/assets/index-a.js", "/assets/index-a.js")).toBe(false);
  });
  test("a missing side never asks for a reload", () => {
    expect(isNewBuild(null, "/assets/index-b.js")).toBe(false);
    expect(isNewBuild("/assets/index-a.js", null)).toBe(false);
  });
});

describe("reloadsQuietly", () => {
  test("the pane list with nothing focused reloads by itself", () => {
    expect(reloadsQuietly("panes", "BODY")).toBe(true);
  });
  test("a pane, a transcript or any other screen keeps its banner", () => {
    for (const screen of ["pane", "session", "terminal", "pi", "inbox"]) expect(reloadsQuietly(screen, "BODY")).toBe(false);
  });
  test("a box being typed in is never reloaded away", () => {
    for (const tag of ["input", "TEXTAREA", "select"]) expect(reloadsQuietly("panes", tag)).toBe(false);
  });
});
