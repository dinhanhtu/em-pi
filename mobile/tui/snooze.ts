// The phone's moon button in the text client: `z` holds back every notification for an hour, `Z` for four, and either one
// lifts a snooze that runs. The server keeps it (snooze.ts), so the phone and every other device see the same switch.

import { untilLabel } from "../web/src/autopilotBanner.ts";
import type { Api } from "./api.ts";

export const SNOOZE_PATH = "/api/snooze";

/** When the running snooze ends, from what GET /api/snooze answered, or null when alerts are on. */
export function snoozeEnd(r: { until?: unknown } | null | undefined, now = Date.now()): number | null {
  return typeof r?.until === "number" && r.until > now ? r.until : null;
}

/** The header notice, which says what the notifications are doing and how to change it. */
export const snoozeNotice = (until: number, now = Date.now()): string => `Alerts snoozed until ${untilLabel(until, now)} (z lifts)`;

/** Snoozes for `minutes`, or lifts a snooze that runs; says what it did. */
export async function changeSnooze(api: Api, until: number | null, minutes: 60 | 240): Promise<{ until: number | null; note: string }> {
  if (until !== null) {
    await api.post(SNOOZE_PATH, { minutes: 0 });
    return { until: null, note: "Alerts are back on." };
  }
  const r = await api.post<{ until?: unknown }>(SNOOZE_PATH, { minutes });
  return { until: snoozeEnd(r), note: `Alerts snoozed for ${minutes === 60 ? "1 hour" : "4 hours"}: nothing is sent, questions and approvals included.` };
}
