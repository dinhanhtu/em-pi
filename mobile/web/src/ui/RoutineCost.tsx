import { usePoll } from "../hooks.ts";
import { compact, money } from "../logic.ts";
import type { StatsRange } from "../types.ts";

interface Spend {
  routine: string;
  cost: number;
  tokens: number;
}

function useSpend(name: string, range: StatsRange): Spend | null {
  const { data } = usePoll<{ range: StatsRange; routines: Spend[] }>(`/api/stats/routines?range=${range}`, 60000);
  return data?.range === range ? (data.routines.find((r) => r.routine === name) ?? null) : null;
}

/** "Spent today $41.94 · 7 days $78.65" on a routine's card; agy and Claude Code steps carry no price, so a routine of those shows tokens. Nothing before it has run. */
export function RoutineCost({ name }: { name: string }) {
  const today = useSpend(name, "today");
  const week = useSpend(name, "7d");
  if (!week) return null;
  const show = (s: Spend | null) => (s ? (s.cost > 0 ? money(s.cost) : `${compact(s.tokens)} tokens`) : "$0.00");
  return <div className="sub">Spent today {show(today)} · 7 days {show(week)}</div>;
}
