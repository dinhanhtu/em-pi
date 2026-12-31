import { useEffect } from "react";
import { canApprove, paneTitle } from "../logic.ts";
import { paneHash } from "../router.ts";
import type { Pane } from "../types.ts";
import { ApprovalPanel } from "./ApprovalPanel.tsx";
import { AskPanel } from "./AskPanel.tsx";
import { AgentChip, StatusChip } from "./Chip.tsx";
import { CodeRunTarget } from "./CodeRun.tsx";
import { QuickSend } from "./QuickSend.tsx";
import { RichText } from "./RichText.tsx";

interface Props {
  pane: Pane;
  replyText?: string | null;
  onClose: () => void;
  onChange: () => void;
}

/** Full-screen view of a pane's pending notification so all approval/ask options fit even on a short popup screen. */
export function AttentionPopup({ pane, replyText, onClose, onChange }: Props) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const done = () => {
    onChange();
    onClose();
  };

  return (
    <div className="snip-panel noti-popup" role="dialog" aria-modal="true" aria-label={`${paneTitle(pane)} options`}>
      <header className="topbar">
        <div className="grow" style={{ minWidth: 0 }}>
          <div className="project">{paneTitle(pane)}</div>
          <div className="sub">{pane.target}</div>
        </div>
        {pane.agent && <AgentChip agent={pane.agent} nested={pane.nested} />}
        <StatusChip status={pane.status} />
        <a className="chip-btn" href={paneHash(pane.paneId)} onClick={onClose}>Open</a>
        <button type="button" className="icon-btn" aria-label="Close popup" onClick={onClose}>{"\u00d7"}</button>
      </header>
      <div className="noti-popup-body">
        {canApprove(pane.agent) && <ApprovalPanel paneId={pane.paneId} onAnswered={done} />}
        {(pane.agent === "omp" || pane.agent === "claude" || pane.agent === "agy") && <AskPanel paneId={pane.paneId} onAnswered={done} />}
        {replyText && (
          <div className="card-reply">
            <CodeRunTarget.Provider value={{ paneId: pane.paneId }}><RichText text={replyText} /></CodeRunTarget.Provider>
          </div>
        )}
        {pane.agent && <QuickSend paneId={pane.paneId} name={paneTitle(pane)} onSent={done} />}
      </div>
    </div>
  );
}
