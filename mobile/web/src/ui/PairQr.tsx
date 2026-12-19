import { useEffect, useMemo, useState } from "react";
import { renderSVG } from "uqr";
import { post } from "../api.ts";
import { countdownLabel } from "../logic.ts";
import { CopyButton } from "./CopyButton.tsx";

interface Code {
  url: string;
  until: number; // ms
}

/** Makes a one-time pairing code and shows it as a QR for another device to scan. Never shows the access token. */
export function PairQr({ onPaired }: { onPaired: () => void }) {
  const [code, setCode] = useState<Code | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    if (!code) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [code]);

  const make = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await post<{ url: string; expiresIn: number }>("/api/pair");
      setCode({ url: r.url, until: Date.now() + r.expiresIn * 1000 });
      setNow(Date.now());
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const left = code ? (code.until - now) / 1000 : 0;
  const live = code !== null && left > 0;
  const image = useMemo(() => (code ? `data:image/svg+xml;utf8,${encodeURIComponent(renderSVG(code.url, { border: 2, ecc: "M" }))}` : ""), [code]);

  // A device that pairs shows up in the list: look again while a code is live.
  useEffect(() => {
    if (!live) return;
    const t = setInterval(onPaired, 3000);
    return () => clearInterval(t);
  }, [live, onPaired]);

  // Until a code is made this is one chip; the QR card appears with the code.
  if (!code) {
    return (
      <div className="toolbar chips">
        <button className="chip-btn" data-track="Pair a device" disabled={busy} title="Show a QR code that signs another phone in with a device of its own" onClick={() => void make()}>Pair a device</button>
        {error && <div className="error" role="alert">{error}</div>}
      </div>
    );
  }

  return (
    <section className="card pair">
      <h2>Pair a device</h2>
      {error && <div className="error" role="alert">{error}</div>}
      {live ? (
        <>
          <img className="qr" src={image} alt="QR code that pairs a device with this dashboard" />
          <div className="sub">Scan it with the em-pi app or a phone camera. One use; expires in {countdownLabel(left)}.</div>
          <div className="pair-actions">
            <CopyButton text={() => code!.url} onError={setError} />
            <button disabled={busy} onClick={() => void make()}>New code</button>
          </div>
        </>
      ) : (
        <>
          <div className="sub">That code has expired.</div>
          <button className="primary" disabled={busy} onClick={() => void make()}>Make a new code</button>
        </>
      )}
    </section>
  );
}
