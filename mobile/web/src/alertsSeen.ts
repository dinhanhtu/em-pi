// Which alerts this device has looked at: the time of its last visit to Recent alerts, kept in this browser. Only the alerts a
// snooze held back count as missed: the rest were sent to the device when they happened.

const KEY = "alerts-seen";

export const seenAt = (): number => {
  try {
    const n = Number(localStorage.getItem(KEY));
    return Number.isFinite(n) ? n : 0;
  } catch {
    return 0;
  }
};

export const markSeen = (now = Date.now()): void => {
  try {
    localStorage.setItem(KEY, String(now));
  } catch {}
};

/** How many alerts held by a snooze came after `seen`. */
export const heldSince = (alerts: { held: boolean; at: number }[], seen: number): number => alerts.filter((a) => a.held && a.at > seen).length;
