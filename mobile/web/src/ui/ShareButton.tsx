import { canShare, shareText } from "../share.ts";

/** Hands `text()` to another app through the phone's share sheet; absent where the browser has none. */
export function ShareButton({ text, title, onError }: { text: () => string; title: string; onError: (message: string) => void }) {
  if (!canShare()) return null;
  return (
    <button onClick={() => void shareText(text(), title).catch((err: Error) => onError(`Could not share: ${err.message}`))}>
      Share
    </button>
  );
}
