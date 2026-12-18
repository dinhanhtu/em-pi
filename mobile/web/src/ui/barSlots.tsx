import { createContext, useContext, useMemo, useState, type ReactNode } from "react";

/**
 * Spots the pane page lends to what lives further down: the top bar's slot takes the steward's status chip and the
 * transcript bar's totals chip (so they share its row), and a place under the top bar takes the steward's details. They are
 * reached through portals; without them each keeps its own row.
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

/** Where the top bar lends room: the steward's status chip first, then whatever the transcript bar docks. Empty, it takes no space. */
export function TopbarSlot() {
  const slots = useBarSlots();
  return <span className="topbar-slot" ref={slots?.setBar}><span className="bar-lead" ref={slots?.setLead} /></span>;
}

/** Under the top bar: the steward's details open here. */
export function StewardBody() {
  return <div className="bar-steward" ref={useBarSlots()?.setBody} />;
}
