import { useState } from "react";
import { cardsLeft, openKey, sendKey } from "../stewardLogic.ts";
import { StewardOpens } from "./StewardOpens.tsx";
import { StewardSends } from "./StewardSends.tsx";
import type { Send } from "./useSteward.ts";

/** The steward's proposals, one card each, with one tap to clear them all: dismissing a stack card by card moved the next card under the thumb. Mounted per report, so a new report starts with none dismissed. */
export function StewardCards({ sends, opens }: { sends: Send[]; opens: string[] }) {
  const [gone, setGone] = useState<ReadonlySet<string>>(new Set());
  const dismiss = (key: string) => setGone((g) => new Set(g).add(key));
  const left = cardsLeft(sends, opens, gone);
  return (
    <>
      <StewardSends sends={sends.filter((s) => !gone.has(sendKey(s.paneId)))} onDismiss={(id) => dismiss(sendKey(id))} />
      <StewardOpens names={opens.filter((n) => !gone.has(openKey(n)))} onDismiss={(n) => dismiss(openKey(n))} />
      {left.length > 1 && <button className="desk-clear" data-track="Dismiss all" onClick={() => setGone(new Set(left.concat([...gone])))}>Dismiss all</button>}
    </>
  );
}
