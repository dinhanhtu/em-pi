import { describe, expect, test } from "bun:test";
import { flipPeek, readsTranscript } from "../web/src/peek.ts";

describe("the Screen peek", () => {
  test("a pane opens on its transcript", () => {
    expect(readsTranscript(null, "%1")).toBe(true);
  });

  test("tapping Screen shows the screen, tapping Transcript goes back", () => {
    const peeking = flipPeek(null, "%1");
    expect(readsTranscript(peeking, "%1")).toBe(false);
    expect(readsTranscript(flipPeek(peeking, "%1"), "%1")).toBe(true);
  });

  test("the peek ends on stepping to another pane", () => {
    expect(readsTranscript(flipPeek(null, "%1"), "%2")).toBe(true);
  });

  test("returning to the pane after another one starts on the transcript too", () => {
    const peeking = flipPeek(null, "%1");
    // The next pane's own peek replaces the first; nothing keeps %1 on its screen.
    expect(readsTranscript(flipPeek(peeking, "%2"), "%1")).toBe(true);
  });
});
