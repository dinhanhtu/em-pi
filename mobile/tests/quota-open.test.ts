import { describe, expect, test } from "bun:test";
import { quotaOpenFlag } from "../web/src/quotaOpen.ts";

describe("quotaOpenFlag", () => {
  test("Stats and the pane list never share a remembered choice", () => {
    expect(quotaOpenFlag("stats").key).not.toBe(quotaOpenFlag("panes").key);
  });

  test("the pane list keeps the key it always had, so a saved choice survives", () => {
    expect(quotaOpenFlag("panes")).toEqual({ key: "em-pi.quota.open", initial: false });
  });

  test("Stats starts with the bars showing", () => {
    expect(quotaOpenFlag("stats").initial).toBe(true);
  });
});
