export type SystemScreen = "panes" | "stats";

/** Each screen remembers its own choice, as the quota bars do: one shared flag meant opening the host details on Stats left
 *  them open on the pane list (9 of 51 toggles in the usage log were the opposite tap on the other screen right after switching).
 *  Stats exists to read them, so it starts open; the pane list keeps them folded so the first agent sits above the fold. */
export const systemOpenFlag = (screen: SystemScreen): { key: string; initial: boolean } =>
  screen === "stats" ? { key: "em-pi.system.open.stats", initial: true } : { key: "em-pi.system.open", initial: false };
