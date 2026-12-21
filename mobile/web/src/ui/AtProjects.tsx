import { usePoll } from "../hooks.ts";
import { atMatches, atPrefix, completeAt, type AtProject } from "../atProjects.ts";
import "./atProjects.css";

/** Under a message box: once the text ends in "@", the project folders that fit what follows it. The list is fetched only then. */
export function AtProjects({ text, onText }: { text: string; onText: (next: string) => void }) {
  const prefix = atPrefix(text);
  const list = usePoll<{ projects: AtProject[] }>(prefix === null ? null : "/api/projects").data;
  const hits = prefix === null || !list ? [] : atMatches(list.projects, prefix);
  if (hits.length === 0) return null;
  return (
    <div className="at-projects" role="listbox" aria-label="Projects">
      {hits.map((p) => (
        // mousedown would take the focus, and with it the keyboard, from the box
        <button key={p.name} type="button" role="option" aria-selected={false} title={p.git ? "Git project" : "Folder"} onMouseDown={(e) => e.preventDefault()} onClick={() => onText(completeAt(text, p.name))}>
          @{p.name}
        </button>
      ))}
    </div>
  );
}
