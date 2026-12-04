import { expect, test } from "bun:test";
import { buildPayload } from "../notify.ts";

const ev = { paneId: "%2", agent: "omp", project: "p", summary: "done", source: "hook" as const };

test("a finished or idle notification has a reply box; one with no pane has nothing to reply to", () => {
  expect(buildPayload(ev).actions).toEqual([{ action: "reply", title: "Reply", type: "text", placeholder: "Message the agent" }]);
  expect(buildPayload({ ...ev, source: "idle" }).actions![0]!.action).toBe("reply");
  expect(buildPayload({ ...ev, paneId: null }).actions).toBeUndefined();
});
