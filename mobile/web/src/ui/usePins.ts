import { useEffect, useState } from "react";
import { del, get, post } from "../api.ts";
import { pinSnippet } from "../logic.ts";
import type { Entry, Pin } from "../types.ts";

/** A session's pinned messages: what is pinned, and pin / unpin. `meta` labels a new pin in the global list. */
export function usePins(id: string, meta: { project?: string; title?: string }) {
  const [pins, setPins] = useState<Pin[]>([]);
  const list = `/api/pins?session=${encodeURIComponent(id)}`;

  useEffect(() => {
    let live = true;
    setPins([]);
    get<{ pins: Pin[] }>(list).then((r) => live && setPins(r.pins), () => {});
    return () => {
      live = false;
    };
  }, [list]);

  const toggle = async (e: Entry) => {
    const was = pins.find((p) => p.id === e.id);
    try {
      if (was) {
        await del(`${list}&id=${encodeURIComponent(e.id)}`);
        setPins((old) => old.filter((p) => p.id !== e.id));
      } else if (e.at !== undefined && e.kind !== "marker") {
        await post("/api/pins", { session: id, id: e.id, at: e.at, ts: e.ts, kind: e.kind, snippet: pinSnippet(e), ...meta });
        setPins((await get<{ pins: Pin[] }>(list)).pins);
      }
    } catch (err) {
      window.alert((err as Error).message);
    }
  };
  return {
    pins,
    pinOf: (e: Entry) => ({ on: pins.some((p) => p.id === e.id), toggle: () => void toggle(e) }),
    unpin: (p: Pin) => void toggle({ id: p.id } as Entry),
  };
}
