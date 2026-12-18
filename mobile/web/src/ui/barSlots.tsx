import { createContext, useContext, useMemo, useState, type ReactNode } from "react";

/**
 * Spots the pane page lends to what lives further down: the top bar's slot takes the transcript bar's totals chip (so the
 * two share one row), and the transcript bar has a place for the steward's status chip and one for its details under the
 * row. They are reached through portals; without them each keeps its own row.
 */
interface Slots {
  bar: HTMLElement | null;
  lead: HTMLElement | null;
  body: HTMLElement | null;
  setBar: (el: HTMLElement | null) => void;
  setLead: (el: HTMLElement | null) => void;
  setBody: (el: HTMLElement | null) => void;
}

const BarSlots = createContext<Slots | null>(null);

export function BarSlotsProvider({ children }: { children: ReactNode }) {
  const [bar, setBar] = useState<HTMLElement | null>(null);
  const [lead, setLead] = useState<HTMLElement | null>(null);
  const [body, setBody] = useState<HTMLElement | null>(null);
  const value = useMemo(() => ({ bar, lead, body, setBar, setLead, setBody }), [bar, lead, body]);
  return <BarSlots.Provider value={value}>{children}</BarSlots.Provider>;
}

export const useBarSlots = () => useContext(BarSlots);

/** Where the top bar lends room to the transcript bar's chips; empty (and no space) when there is no transcript bar. */
export function TopbarSlot() {
  return <span className="topbar-slot" ref={useBarSlots()?.setBar} />;
}
