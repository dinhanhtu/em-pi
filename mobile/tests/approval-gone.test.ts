import { describe, expect, test } from "bun:test";
import { approvalGone, approvalStale } from "../web/src/approvalLogic.ts";

describe("approval gone", () => {
  test("only a 404 (the pane closed) stops the asking; a blip or a restart keeps it", () => {
    expect(approvalGone(Object.assign(new Error("Pane no longer exists."), { status: 404 }))).toBe(true);
    expect(approvalGone(Object.assign(new Error("down"), { status: 502 }))).toBe(false);
    expect(approvalGone(new Error("Failed to fetch"))).toBe(false);
    expect(approvalGone(null)).toBe(false);
  });
});

describe("approval stale", () => {
  test("only the 409 (the dialog moved on) is a stale tap; a refusal or a blip is not", () => {
    expect(approvalStale(Object.assign(new Error("That approval is no longer on screen."), { status: 409 }))).toBe(true);
    expect(approvalStale(Object.assign(new Error("No such choice."), { status: 400 }))).toBe(false);
    expect(approvalStale(new Error("Failed to fetch"))).toBe(false);
    expect(approvalStale(null)).toBe(false);
  });
});
