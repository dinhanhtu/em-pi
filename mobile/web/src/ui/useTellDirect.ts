import { useEffect, useState } from "react";
import { getTellDirect, setTellDirect } from "../tell.ts";

/** "Send commands without asking", kept on the server so the desk, a pane's box and the agents' own prompts all follow it. Off until switched on. */
export function useTellDirect() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    let live = true;
    getTellDirect().then((d) => live && setOn(d), () => {});
    return () => {
      live = false;
    };
  }, []);
  const set = (next: boolean) => {
    setOn(next);
    setTellDirect(next).then(setOn, () => setOn(!next));
  };
  return { on, set };
}
