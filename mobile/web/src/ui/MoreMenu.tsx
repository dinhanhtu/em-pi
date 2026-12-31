import { go } from "../router.ts";
import { MoreIcon } from "./icons.tsx";
import { usePopover } from "./usePopover.ts";
import { usePush } from "./usePush.ts";

/** The top bar's overflow: what the six icons have no room for. The Inbox is not here: it is the sparkle button beside it, with its count. */
export function MoreMenu({ onMessage }: { onMessage: (m: string | null) => void }) {
  const { open, setOpen, wrapRef } = usePopover();
  const push = usePush(onMessage);
  const run = (act: () => void) => () => {
    setOpen(false);
    act();
  };
  return (
    <div className="look-picker" ref={wrapRef}>
      <button className="icon-btn" aria-label="More" aria-expanded={open} aria-haspopup="menu" title="More" onClick={() => setOpen(!open)}>
        <MoreIcon />
      </button>
      {open && (
        <div className="look-menu" role="menu" aria-label="More">
          <button type="button" role="menuitem" onClick={run(() => go("#/pc"))}>This PC</button>
          <button type="button" role="menuitem" onClick={run(() => go("#/devices"))}>Devices and pairing</button>
          <button type="button" role="menuitem" onClick={run(push.toggle)}>{push.label}</button>
        </div>
      )}
    </div>
  );
}
