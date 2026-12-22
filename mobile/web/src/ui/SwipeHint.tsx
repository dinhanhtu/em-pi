export const SWIPE_HINT_KEY = "em-pi.panes.swipeHintSeen";

/** Once per phone: tells a touch screen that a swipe steps between projects. *Got it*, or a real swipe, ends it for good. */
export function SwipeHint({ show, onSeen }: { show: boolean; onSeen: () => void }) {
  if (!show || !matchMedia("(pointer: coarse)").matches) return null;
  return (
    <div className="swipe-hint" role="note">
      <span>Swipe left or right to change project.</span>
      <button className="chip-btn" data-track="Got it, swipe hint" onClick={onSeen}>Got it</button>
    </div>
  );
}
