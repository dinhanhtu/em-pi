export const SWIPE_HINT_KEY = "em-pi.panes.swipeHintSeen";
export const PANE_SWIPE_HINT_KEY = "em-pi.pane.swipeHintSeen";

/** Once per phone: tells a touch screen that a swipe moves along (projects on the list, panes on a pane page). *Got it*, or a real swipe, ends it for good. */
export function SwipeHint({ show, text, label, onSeen }: { show: boolean; text: string; label: string; onSeen: () => void }) {
  if (!show || !matchMedia("(pointer: coarse)").matches) return null;
  return (
    <div className="swipe-hint" role="note">
      <span>{text}</span>
      <button className="chip-btn" data-track={label} onClick={onSeen}>Got it</button>
    </div>
  );
}
