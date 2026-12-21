import { useEffect, useState } from "react";
import { androidNotify } from "../android.ts";

/** Notifications in the Android app: it keeps a connection to the server and shows them itself, as its WebView cannot receive web push. */
export function AndroidNotify() {
  const app = androidNotify();
  const [on, setOn] = useState(false);
  useEffect(() => {
    let live = true;
    void app?.get().then((v) => live && setOn(v), () => {});
    return () => void (live = false);
  }, []);
  if (!app) return null;
  return (
    <section className="card">
      <label className="snip-opt" data-track="Android notification option">
        <input type="checkbox" checked={on} onChange={(e) => { setOn(e.target.checked); app.set(e.target.checked); }} />
        Notifications in this app. Choose which kinds below.
      </label>
    </section>
  );
}
