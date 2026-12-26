// The phone's Notifications settings that belong to the whole server, in the text client: at how much left a quota warning is
// pushed (`/api/quota/level`), the daily summary (`/api/digest`: on or off, its time, the two cost limits, send it now) and whether
// finish and question notifications are written in the steward's words (`/api/steward-notify`).
// The per-device switches (which kinds a phone is pushed, its quiet hours) stay on the phone, where the subscription lives.

import type { Api } from "./api.ts";
import { selectRow, t } from "./theme.ts";

export const LEVEL_PATH = "/api/quota/level";
export const DIGEST_PATH = "/api/digest";
export const NOTIFY_PATH = "/api/steward-notify";

export interface Digest {
  enabled: boolean;
  time: string;
  tz: string;
  budget: number | null;
  routineBudget: number | null;
}

/** The model and focus are the ones the phone copied to the server; a switch here sends them back unchanged. */
export interface Notify {
  on: boolean;
  model: string;
  focus: string;
}

export type SettingRow = "level" | "enabled" | "time" | "budget" | "routineBudget" | "notify" | "test";
export const SETTING_ROWS: SettingRow[] = ["level", "enabled", "time", "budget", "routineBudget", "notify", "test"];

export interface SettingsState {
  level: number;
  levels: number[];
  digest: Digest;
  notify: Notify;
  sel: number;
  /** The text being typed for the chosen row, or null. */
  typed: string | null;
}

export type SettingsStep = "back" | "test" | { level: number } | { digest: Partial<Digest> } | { notify: boolean } | { bad: string } | null;

export const startSettings = (level: { level: number; levels: number[] }, digest: Digest, notify: Notify): SettingsState => ({ level: level.level, levels: level.levels, digest, notify, sel: 0, typed: null });

export const readSettings = async (api: Api): Promise<SettingsState> => startSettings(await api.get(LEVEL_PATH), await api.get(DIGEST_PATH), await api.get(NOTIFY_PATH));

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

/** The text a typed row starts from. */
const current = (s: SettingsState, row: SettingRow): string => (row === "time" ? s.digest.time : String(s.digest[row as "budget" | "routineBudget"] ?? ""));

/** What a finished entry sets, or why it is refused; an empty limit switches the warning off, as on the phone. */
function entry(row: SettingRow, text: string): SettingsStep {
  const v = text.trim();
  if (row === "time") return HHMM.test(v) ? { digest: { time: v } } : { bad: "The time is HH:MM, such as 18:00." };
  if (v === "") return { digest: { [row]: null } };
  const n = Number(v.replace(/^\$/, ""));
  return Number.isFinite(n) && n > 0 && n <= 100_000 ? { digest: { [row]: Math.round(n * 100) / 100 } } : { bad: "The limit is dollars above 0, or empty for off." };
}

/** One key: moves, cycles the quota level, toggles the summary, opens a typed row; the step is for the caller to send. */
export function settingsKey(s: SettingsState, k: string): SettingsStep {
  const row = SETTING_ROWS[s.sel]!;
  if (s.typed !== null) {
    if (k === "esc") s.typed = null;
    else if (k === "enter") {
      const step = entry(row, s.typed);
      if (typeof step === "object" && step && "digest" in step) s.typed = null;
      return step;
    } else if (k === "backspace") s.typed = [...s.typed].slice(0, -1).join("");
    else if ([...k].length === 1) s.typed += k;
    return null;
  }
  if (k === "q" || k === "esc") return "back";
  if (k === "up" || k === "k") s.sel = Math.max(0, s.sel - 1);
  else if (k === "down" || k === "j") s.sel = Math.min(SETTING_ROWS.length - 1, s.sel + 1);
  else if (row === "level" && (k === "left" || k === "h" || k === "right" || k === "l" || k === "enter" || k === " ")) {
    const back = k === "left" || k === "h";
    const at = Math.max(0, s.levels.indexOf(s.level));
    return { level: s.levels[(at + (back ? s.levels.length - 1 : 1)) % s.levels.length]! };
  } else if (k === "enter" || k === " ") {
    if (row === "enabled") return { digest: { enabled: !s.digest.enabled } };
    if (row === "notify") return { notify: !s.notify.on };
    if (row === "test") return "test";
    if (row === "time" || row === "budget" || row === "routineBudget") s.typed = current(s, row);
  }
  return null;
}

const money = (n: number | null): string => (n === null ? "off" : `$${n}`);

const label = (s: SettingsState, row: SettingRow): [string, string] => {
  const d = s.digest;
  if (row === "level") return ["Warn a quota at", `${s.level}% left  (←→ change)`];
  if (row === "enabled") return ["Daily summary", d.enabled ? "on" : "off"];
  if (row === "time") return ["Summary at", `${d.time} (${d.tz})`];
  if (row === "budget") return ["Warn when a day's cost passes", money(d.budget)];
  if (row === "routineBudget") return ["Warn when one routine's day passes", money(d.routineBudget)];
  if (row === "notify") return ["Notify in the steward's words", s.notify.on ? `on${s.notify.model ? `  (${s.notify.model})` : ""}` : "off"];
  return ["Send today's summary now", ""];
};

export function settingsLines(s: SettingsState, w: number): string[] {
  const head = [`  ${t.accent("Alert settings")}  ${t.muted("one setting for every device")}`];
  const rows = SETTING_ROWS.map((row, n) => {
    const [name, value] = label(s, row);
    const on = n === s.sel;
    return selectRow(` ${on ? t.fg(name) : t.soft(name)}  ${t.cyan(value)}`, on, w);
  });
  return [...head, ...rows, ...(s.typed !== null ? ["", `  ${t.muted(`${label(s, SETTING_ROWS[s.sel]!)[0]} ›`)} ${s.typed}▏`] : [])];
}

export const settingsHint = (s: SettingsState): string =>
  s.typed !== null ? "Enter save · Esc cancel · empty limit: off" : "↑↓ choose · ←→ or Enter change · Enter on a time or limit types it · q back";

/** Sends what the step set and says what changed; a refused change leaves the screen as it was. */
export async function applySetting(api: Api, s: SettingsState, step: Exclude<SettingsStep, "back" | null | { bad: string }>): Promise<string> {
  if (step === "test") {
    const { sent } = await api.post<{ sent: number }>(`${DIGEST_PATH}/test`);
    return sent ? "Sent." : "Nothing received it: no browser has notifications on and no app is connected to the server right now.";
  }
  if ("level" in step) {
    s.level = (await api.post<{ level: number }>(LEVEL_PATH, { level: step.level })).level;
    return `Quota warnings start at ${s.level}% left.`;
  }
  if ("notify" in step) {
    const { model, focus } = s.notify;
    s.notify = await api.post<Notify>(NOTIFY_PATH, { on: step.notify, model, focus });
    return step.notify ? "Notifications are written in the steward's words." : "Notifications are the agent's own last line again.";
  }
  const { enabled, time, tz, budget, routineBudget } = { ...s.digest, ...step.digest };
  s.digest = await api.post<Digest>(DIGEST_PATH, { enabled, time, tz, budget, routineBudget });
  return "Saved.";
}
