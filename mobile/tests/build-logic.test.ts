import { describe, expect, test } from "bun:test";
import { bundleOf, holdsUnsavedText, isNewBuild, reloadButton, reloadsOnMove, reloadsQuietly, reloadsWhenIdle } from "../web/src/buildLogic.ts";

describe("reloadButton", () => {
  test("a reload under way shows it and cannot be tapped again", () => {
    expect(reloadButton(true)).toEqual({ label: "Reloading…", disabled: true });
  });
  test("before the tap it reads Reload and is live", () => {
    expect(reloadButton(false)).toEqual({ label: "Reload", disabled: false });
  });
});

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
  test("the quiet screens with nothing focused or typed reload by themselves", () => {
    for (const screen of ["panes", "pane", "stats", "tasks", "projects", "inbox", "explorer", "console"]) expect(reloadsQuietly(screen, "BODY", false)).toBe(true);
  });
  test("a transcript, a terminal or any other screen keeps its banner", () => {
    for (const screen of ["session", "terminal", "pc", "git", "share"]) expect(reloadsQuietly(screen, "BODY", false)).toBe(false);
  });
  test("a box being typed in is never reloaded away", () => {
    for (const tag of ["input", "TEXTAREA", "select"]) for (const screen of ["panes", "pane", "console", "explorer"]) expect(reloadsQuietly(screen, tag, false)).toBe(false);
  });
  test("a box holding text keeps the banner even when it is not focused", () => {
    expect(reloadsQuietly("pane", "BODY", true)).toBe(false);
  });
});

describe("reloadsOnMove", () => {
  test("an offered build is taken on moving to a quiet screen", () => {
    for (const screen of ["panes", "pane", "stats"]) expect(reloadsOnMove("/assets/index-B.js", null, screen, "A", false)).toBe(true);
  });
  test("nothing is offered, or the person said Not now to this build: no reload", () => {
    expect(reloadsOnMove(null, null, "pane", "A", false)).toBe(false);
    expect(reloadsOnMove("/assets/index-B.js", "/assets/index-B.js", "pane", "A", false)).toBe(false);
  });
  test("a newer build than the one declined is taken again", () => {
    expect(reloadsOnMove("/assets/index-C.js", "/assets/index-B.js", "panes", "A", false)).toBe(true);
  });
  test("a screen that loses state or a box holding text keeps the banner", () => {
    expect(reloadsOnMove("/assets/index-B.js", null, "session", "A", false)).toBe(false);
    expect(reloadsOnMove("/assets/index-B.js", null, "pane", "A", true)).toBe(false);
  });
});

describe("reloadsWhenIdle", () => {
  const B = "/assets/index-B.js";
  test("an offered build is taken after 30 s without a touch on a quiet screen", () => {
    expect(reloadsWhenIdle(B, null, "pane", "BODY", false, 30_000, false)).toBe(true);
    expect(reloadsWhenIdle(B, null, "pane", "BODY", false, 29_999, false)).toBe(false);
  });
  test("a recording or transcription, a box holding text, a box in use, or Not now keeps the page", () => {
    expect(reloadsWhenIdle(B, null, "pane", "BODY", false, 60_000, true)).toBe(false);
    expect(reloadsWhenIdle(B, null, "pane", "BODY", true, 60_000, false)).toBe(false);
    expect(reloadsWhenIdle(B, null, "pane", "TEXTAREA", false, 60_000, false)).toBe(false);
    expect(reloadsWhenIdle(B, B, "pane", "BODY", false, 60_000, false)).toBe(false);
  });
  test("a screen that loses state keeps the banner however long it is left", () => {
    expect(reloadsWhenIdle(B, null, "session", "BODY", false, 600_000, false)).toBe(false);
  });
});

describe("holdsUnsavedText", () => {
  test("a draft the phone also saved does not keep the banner", () => {
    expect(holdsUnsavedText([{ value: "git push", kept: true }])).toBe(false);
  });
  test("text only in the page does, even beside a saved draft", () => {
    expect(holdsUnsavedText([{ value: "git push", kept: true }, { value: "note", kept: false }])).toBe(true);
  });
  test("empty boxes never do", () => {
    expect(holdsUnsavedText([{ value: "", kept: false }])).toBe(false);
    expect(holdsUnsavedText([])).toBe(false);
  });
});
