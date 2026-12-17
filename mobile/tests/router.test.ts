import { describe, expect, test } from "bun:test";
import { parseHash, sessionHash } from "../web/src/hash.ts";

describe("session links", () => {
  test("a link to a message round-trips its session, position and message id", () => {
    const h = sessionHash("abc--sub~x", 162907, "126:0");
    expect(parseHash(h)).toEqual({ name: "session", id: "abc--sub~x", jump: { at: 162907, hit: "126:0" } });
  });

  test("a plain session link and a damaged jump both open the session from its end", () => {
    expect(parseHash("#/session/s1")).toEqual({ name: "session", id: "s1" });
    for (const bad of ["#/session/s1/-5/m", "#/session/s1/x/m", "#/session/s1/5", "#/session/s1/1.5/m"]) expect(parseHash(bad)).toEqual({ name: "session", id: "s1" });
  });

  test("the pinned list has its own route", () => {
    expect(parseHash("#/pins")).toEqual({ name: "pins" });
    expect(parseHash("#/share")).toEqual({ name: "share" });
  });
});

describe("git view", () => {
  test("has a route per pane", () => {
    expect(parseHash("#/git/%251")).toEqual({ name: "git", id: "%1" });
    expect(parseHash("#/git")).toEqual({ name: "panes" });
  });
});

describe("explorer view", () => {
  test("has a route per pane", () => {
    expect(parseHash("#/explorer/%251")).toEqual({ name: "explorer", id: "%1" });
    expect(parseHash("#/explorer")).toEqual({ name: "panes" });
  });
});
