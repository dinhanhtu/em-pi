import { describe, expect, test } from "bun:test";
import { GHOST_SENT_MS, ghostWasSent, markGhostSent } from "../web/src/ghostSent.ts";

describe("suggestions already sent", () => {
  test("the words sent from a card are not offered again in that pane's box", () => {
    markGhostSent("%1", "  commit and push ", 1000);
    expect(ghostWasSent("%1", "commit and push", 1500)).toBe(true);
    expect(ghostWasSent("%1", "run the tests", 1500)).toBe(false);
    expect(ghostWasSent("%2", "commit and push", 1500)).toBe(false);
  });

  test("the same words offered much later are a new suggestion", () => {
    markGhostSent("%3", "continue", 1000);
    expect(ghostWasSent("%3", "continue", 1000 + GHOST_SENT_MS)).toBe(false);
  });

  test("a pane without an id never counts as sent", () => {
    expect(ghostWasSent(undefined, "continue")).toBe(false);
  });
});
