import { describe, expect, test } from "bun:test";
import { sessionIdOf } from "../session-id.ts";

describe("sessionIdOf", () => {
  test("reads the uuid from an omp file name and from a Claude one", () => {
    expect(sessionIdOf("/h/.omp/agent/sessions/-x/2026-12-24T16-09-52-513Z_07449502-da68-465c-bae2-ae1b4a49d3ce.jsonl")).toBe("07449502-da68-465c-bae2-ae1b4a49d3ce");
    expect(sessionIdOf("/h/.claude/projects/-x/AB12CD34-0000-4000-8000-0123456789AB.jsonl")).toBe("ab12cd34-0000-4000-8000-0123456789ab");
  });
  test("a missing file or a name with no uuid has no id", () => {
    expect(sessionIdOf(null)).toBeNull();
    expect(sessionIdOf("/h/sessions/notes.jsonl")).toBeNull();
    expect(sessionIdOf("/h/sessions/07449502-da68-465c-bae2-ae1b4a49d3ce.txt")).toBeNull();
  });
});
