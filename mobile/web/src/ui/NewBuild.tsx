import { useEffect, useState } from "react";
import { bundleOf, isNewBuild } from "../buildLogic.ts";

const CHECK_MS = 300_000;

/** Offers a reload once the server serves a newer build than the one this page loaded. */
export function NewBuild() {
  const [served, setServed] = useState<string | null>(null);
  const [later, setLater] = useState<string | null>(null);
  useEffect(() => {
    const running = bundleOf(document.head.innerHTML);
    if (!running) return;
    const check = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const res = await fetch("/index.html", { cache: "no-store" });
        const next = res.ok ? bundleOf(await res.text()) : null;
        setServed(isNewBuild(running, next) ? next : null);
      } catch {}
    };
    void check();
    const timer = setInterval(check, CHECK_MS);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, []);
  if (!served || later === served) return null;
  return (
    <div className="new-build" role="status">
      <span>A new version is ready.</span>
      <button type="button" data-track="Reload for new version" onClick={() => location.reload()}>Reload</button>
      <button type="button" data-track="Not now for new version" onClick={() => setLater(served)}>Not now</button>
    </div>
  );
}
