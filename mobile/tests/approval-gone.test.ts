import { describe, expect, test } from "bun:test";
import { approvalGone } from "../web/src/approvalLogic.ts";

describe("approval gone", () => {
  test("only a 404 (the pane closed) stops the asking; a blip or a restart keeps it", () => {
    expect(approvalGone(Object.assign(new Error("Pane no longer exists."), { status: 404 }))).toBe(true);
    expect(approvalGone(Object.assign(new Error("down"), { status: 502 }))).toBe(false);
    expect(approvalGone(new Error("Failed to fetch"))).toBe(false);
    expect(approvalGone(null)).toBe(false);
  });
});
