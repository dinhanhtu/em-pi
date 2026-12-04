import { useState } from "react";
import { androidNotify } from "../android.ts";

/** Notifications in the Android app: it keeps a connection to the server and shows them itself, as its WebView cannot receive web push. */
export function AndroidNotify() {
  const app = androidNotify();
  const [on, setOn] = useState(app?.on ?? false);
  if (!app) return null;
  return (
    <section className="card">
      <label className="snip-opt">
        <input type="checkbox" checked={on} onChange={(e) => { setOn(e.target.checked); app.set(e.target.checked); }} />
        Notifications in this app (needs you, finished, looks idle). Choose which kinds in Android's notification settings for em-pi.
      </label>
    </section>
  );
}
