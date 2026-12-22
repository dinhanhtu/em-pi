import { describe, expect, test } from "bun:test";
import { questionGone, questionMoved } from "../web/src/askErrors.ts";

const status = (n: number) => Object.assign(new Error("x"), { status: n });

describe("ask errors", () => {
  test("a 410 is a question that is gone; a 409 is a stale copy; nothing else is either", () => {
    expect(questionGone(status(410))).toBe(true);
    expect(questionMoved(status(409))).toBe(true);
    expect(questionGone(status(409))).toBe(false);
    expect(questionMoved(status(410))).toBe(false);
    expect(questionMoved(status(400))).toBe(false);
    expect(questionMoved(new Error("Failed to fetch"))).toBe(false);
    expect(questionMoved(null)).toBe(false);
  });
});
