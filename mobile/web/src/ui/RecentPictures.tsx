import { usePoll } from "../hooks.ts";
import "./recentPictures.css";

export interface Picture {
  name: string;
  path: string;
  url: string;
}

/**
 * The pictures any paired device attached lately, newest first, kept on this machine: tap one to attach it again
 * without picking and uploading it a second time. One already in the message is shown as taken.
 */
export function RecentPictures({ taken, onChoose }: { taken: string[]; onChoose: (p: Picture) => void }) {
  const list = usePoll<{ pictures: Picture[] }>("/api/uploads");
  if (list.error && !list.data) return <div className="recent-pictures"><span className="attachment-note error" role="alert">Could not load the recent pictures.</span></div>;
  if (!list.data) return <div className="recent-pictures"><span className="attachment-note">Loading…</span></div>;
  if (list.data.pictures.length === 0) return <div className="recent-pictures"><span className="attachment-note">No picture has been attached yet.</span></div>;
  return (
    <div className="recent-pictures" role="group" aria-label="Recent pictures">
      {list.data.pictures.map((p) => (
        <button key={p.name} type="button" className="recent-picture" data-track="Pick a recent picture" aria-pressed={taken.includes(p.path)} aria-label="Attach this picture" disabled={taken.includes(p.path)} onClick={() => onChoose(p)}>
          <img src={p.url} loading="lazy" alt="" />
        </button>
      ))}
    </div>
  );
}
