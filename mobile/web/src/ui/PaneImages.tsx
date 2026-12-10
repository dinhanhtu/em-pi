import { usePoll } from "../hooks.ts";
import { recentImages } from "../logic.ts";
import type { Entry } from "../types.ts";

/**
 * The live screen is plain text, so a pasted screenshot only shows as "[Image #1]" there.
 * This strip shows the images from the pane's session; tap one to open it full size.
 */
export function PaneImages({ paneId }: { paneId: string }) {
  const session = usePoll<{ id: string }>(`/api/panes/${encodeURIComponent(paneId)}/session`, 60000);
  const page = usePoll<{ entries: Entry[] }>(session.data ? `/api/sessions/${session.data.id}?limit=100` : null, 15000);
  const urls = recentImages(page.data?.entries ?? []);
  if (urls.length === 0) return null;
  return (
    <details className="pane-images">
      <summary data-track="Recent images">Recent images · {urls.length}</summary>
      <div className="pane-images-strip">
        {urls.map((u) => (
          <a key={u} href={u} target="_blank" rel="noreferrer" aria-label="Open image full size">
            <img src={u} loading="lazy" alt="Image from this session" />
          </a>
        ))}
      </div>
    </details>
  );
}
