import { usePoll } from "../hooks.ts";
import type { Quota } from "../types.ts";

/** One poll cadence for every quota reader (the bottom bar and the Stats meters), so they never disagree on how fresh the numbers are. */
export const useQuota = () => usePoll<Quota>("/api/quota", 30000);
