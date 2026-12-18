import { createContext, useContext, useMemo, useState, type ReactNode } from "react";

/**
 * Two spots in the transcript bar that the pane's steward fills: its status chip in the bar's row, and its details under
 * the row. The steward lives above the transcript, so it reaches them through portals; without a bar it keeps its own row.
 */
interface Slots {
  lead: HTMLElement | null;
  body: HTMLElement | null;
  setLead: (el: HTMLElement | null) => void;
  setBody: (el: HTMLElement | null) => void;
}

const BarSlots = createContext<Slots | null>(null);

export function BarSlotsProvider({ children }: { children: ReactNode }) {
  const [lead, setLead] = useState<HTMLElement | null>(null);
  const [body, setBody] = useState<HTMLElement | null>(null);
  const value = useMemo(() => ({ lead, body, setLead, setBody }), [lead, body]);
  return <BarSlots.Provider value={value}>{children}</BarSlots.Provider>;
}

export const useBarSlots = () => useContext(BarSlots);
