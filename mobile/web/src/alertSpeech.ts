// What the page says aloud when the server announces that an agent needs you (a finish is only a notification). The words come from the same
// payload as the notification, so with "Notify in plain words" on they are the steward's sentence. Kept apart from the
// hook so the wording can be tested without a browser.

import { useSyncExternalStore } from "react";

const KEY = "steward-alerts";
const MAX_CHARS = 300;
const PLACEHOLDER = /^\((no output|waiting for input|approval needed)\)$/;
const listeners = new Set<() => void>();

const clean = (s: unknown): string =>
  (typeof s === "string" ? s : "")
    .replace(/\x1b\[[0-9;?]*[A-Za-z]/g, "")
    .replace(/\s*[\u00b7|\u2022]\s*/g, ", ")
    .replace(/[\p{Extended_Pictographic}\u200d\ufe0f]/gu, "")
    .replace(/\s+/g, " ")
    .trim();

const sentence = (s: string): string => (/[.!?]$/.test(s) ? s : `${s}.`);

/** The text to read for a needs-you announcement (a question or an approval), or null for any other notification (a finish, idle, quota, digest, gates) or one with nothing to say. */
export function spokenAlert(raw: unknown): string | null {
  const p = raw as { tag?: unknown; kind?: unknown; title?: unknown; body?: unknown } | null;
  if (!p || typeof p.tag !== "string" || !p.tag.startsWith("finish-") || p.kind !== "needs") return null;
  const title = clean(p.title).replace(/,\s*,/g, ",");
  let body = clean(p.body);
  if (PLACEHOLDER.test(body) || !/\p{L}{2}/u.test(body)) body = ""; // a bare prompt such as "$" is not worth hearing
  const text = [title, body].filter(Boolean).map((s) => sentence(s.replace(/,$/, ""))).join(" ");
  if (!text) return null;
  return text.length <= MAX_CHARS ? text : `${text.slice(0, MAX_CHARS).replace(/\s+\S*$/, "")}\u2026`;
}

/** Whether this device reads alerts aloud. One shared value, so the switch in the steward's settings and the listener at the top of the app agree. */
export const alertVoiceOn = (): boolean => {
  try {
    return localStorage.getItem(KEY) !== "0"; // on until a device switches it off
  } catch {
    return true;
  }
};
export function setAlertVoice(on: boolean): void {
  try {
    localStorage.setItem(KEY, on ? "1" : "0");
  } catch {}
  listeners.forEach((l) => l());
}
export const useAlertVoice = (): boolean =>
  useSyncExternalStore((l) => (listeners.add(l), () => void listeners.delete(l)), alertVoiceOn);

let blocked = false;
/** True while the browser refuses to speak until the page is tapped once. */
export function setAlertBlocked(b: boolean): void {
  if (b === blocked) return;
  blocked = b;
  listeners.forEach((l) => l());
}
export const useAlertBlocked = (): boolean =>
  useSyncExternalStore((l) => (listeners.add(l), () => void listeners.delete(l)), () => blocked);
