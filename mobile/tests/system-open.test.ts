import { describe, expect, test } from "bun:test";
import { systemOpenFlag } from "../web/src/systemOpen.ts";

describe("systemOpenFlag", () => {
  test("Stats and the pane list never share a remembered choice", () => {
    expect(systemOpenFlag("stats").key).not.toBe(systemOpenFlag("panes").key);
  });

  test("the pane list keeps the key it always had, so a saved choice survives", () => {
    expect(systemOpenFlag("panes")).toEqual({ key: "em-pi.system.open", initial: false });
  });

  test("Stats starts with the host details showing", () => {
    expect(systemOpenFlag("stats").initial).toBe(true);
  });
});
