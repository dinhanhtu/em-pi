import { useState } from "react";
import "./replyImage.css";

/** A picture a reply names. A path on the host is fetched through the pane (the server serves raster files from a few folders only); a web address stays a link, so a reply cannot make the phone load it. */
export function ReplyImage({ pane, src, alt }: { pane: string | null; src: string; alt: string }) {
  const [failed, setFailed] = useState(false);
  if (/^[a-z][a-z0-9+.-]*:/i.test(src) && !/^file:/i.test(src)) {
    return /^https?:/i.test(src) ? <a href={src} target="_blank" rel="noopener noreferrer">{alt || src}</a> : <>{alt || src}</>;
  }
  if (!pane || failed) return <code>{alt ? `${alt} (${src})` : src}</code>;
  const url = `/api/panes/${encodeURIComponent(pane)}/explorer/image?path=${encodeURIComponent(src)}`;
  return (
    <a className="reply-image" href={url} target="_blank" rel="noreferrer" aria-label="Open image full size">
      <img src={url} alt={alt} loading="lazy" onError={() => setFailed(true)} />
    </a>
  );
}
