import { runLength, timeAgo } from "./logic.ts";
import type { Status } from "./types.ts";

const HINT: Record<Status, (since: number | null) => string> = {
  working: () => "output is changing",
  attention: () => "answer below",
  idle: (since) => (since === null ? "" : since > Date.now() - 60000 ? "just went quiet" : `quiet for ${timeAgo(since)}`),
};

/** What the status chip's line says besides the word: how long a run has gone, what to do, or how long it has been quiet. */
export const statusHint = (status: Status, since: number | null, runStart?: number | null): string => (status === "working" && runStart ? `running ${runLength(runStart)}` : HINT[status](since));
