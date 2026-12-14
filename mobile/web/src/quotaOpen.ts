export type QuotaScreen = "panes" | "stats";

/** Each screen remembers its own choice. One shared flag made opening the bars on Stats push the first agent down the pane list
 *  (28 of 107 toggles in the usage log were a Hide or Show on the other screen right after switching).
 *  Stats exists to read the quota, so it starts open; the pane list keeps the bars folded so the first agent sits above the fold. */
export const quotaOpenFlag = (screen: QuotaScreen): { key: string; initial: boolean } =>
  screen === "stats" ? { key: "em-pi.quota.open.stats", initial: true } : { key: "em-pi.quota.open", initial: false };
