import { expect, test } from "bun:test";
import { firstTimestamp } from "../pane-session-start.ts";

test("omp's session line gives the start, skipping lines without a time", () => {
  const log = [
    '{"type":"title","title":"x","updatedAt":"2026-12-29T07:13:36.321Z"}',
    '{"type":"session","id":"a","timestamp":"2026-12-24T16:09:52.513Z"}',
    '{"type":"model_change","timestamp":"2026-12-24T16:09:52.887Z"}',
  ].join("\n");
  expect(firstTimestamp(log)).toBe(Date.parse("2026-12-24T16:09:52.513Z"));
});

test("Claude and agy logs give their first time; a log with none gives null", () => {
  expect(firstTimestamp('{"type":"summary"}\n{"type":"queue-operation","timestamp":"2026-12-25T00:25:26.566Z"}')).toBe(Date.parse("2026-12-25T00:25:26.566Z"));
  expect(firstTimestamp('{"type":"USER_INPUT","created_at":"2026-12-25T01:00:00Z"}')).toBe(Date.parse("2026-12-25T01:00:00Z"));
  expect(firstTimestamp('{"type":"summary"}\nnot json timestamp')).toBeNull();
});
