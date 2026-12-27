import { useEffect, useState } from "react";
import { CHANGED, LOOKS, currentLook, setLook } from "../look.ts";
import { LookIcon } from "./icons.tsx";

export function LookButton() {
  const [look, setShown] = useState(currentLook);
  // The app can change the look from its own screens while this page is open.
  useEffect(() => {
    const sync = () => setShown(currentLook());
    window.addEventListener(CHANGED, sync);
    return () => window.removeEventListener(CHANGED, sync);
  }, []);
  const next = LOOKS[(LOOKS.indexOf(look) + 1) % LOOKS.length]!;
  return (
    <button className="icon-btn" aria-label={`Look: ${look}. Tap for ${next}`} title={`Look: ${look}`} onClick={() => setLook(next)}>
      <LookIcon />
    </button>
  );
}
