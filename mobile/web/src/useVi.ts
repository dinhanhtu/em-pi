import { useEffect, useState } from "react";
import { post } from "./api.ts";
import { translateText } from "./translateLogic.ts";

/**
 * VI for one piece of text (a transcript message, a pane card's reply): the toggle, and the words to show. It starts in
 * English and stores nothing; the translation is kept for the text it was made from, and a failed one goes back to
 * English so the next tap retries.
 */
export function useVi(text: string, project: string | undefined): { on: boolean; toggle: () => void; shown: string } {
  const [on, setOn] = useState(false);
  const [out, setOut] = useState<{ src: string; vi: string } | null>(null);
  useEffect(() => {
    if (!on || !project || out?.src === text) return;
    let dead = false;
    void translateText(post, text, project).then((t) => {
      if (dead) return;
      if (t) setOut({ src: text, vi: t });
      else setOn(false);
    });
    return () => { dead = true; };
  }, [on, project, text]);
  return { on, toggle: () => setOn((v) => !v), shown: on && out?.src === text ? out.vi : text };
}
