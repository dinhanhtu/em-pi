import type { LogFilter } from "../git.ts";
import { NO_FILTER } from "../git.ts";

/** The history's filters: text, a file or folder, and a first and last day. Changes are applied by the parent after a pause. */
export function GitLogFilters({ value, onChange }: { value: LogFilter; onChange: (next: LogFilter) => void }) {
  const set = (key: keyof LogFilter) => (e: { target: { value: string } }) => onChange({ ...value, [key]: e.target.value });
  const text = { autoCapitalize: "none", autoCorrect: "off", spellCheck: false } as const;
  return (
    <div className="git-log-filters">
      <input type="search" value={value.query} onChange={set("query")} placeholder="Search message or author" aria-label="Search commits by message or author" maxLength={200} {...text} />
      <input type="text" className="field" value={value.path} onChange={set("path")} placeholder="File or folder, e.g. mobile/git-log.ts" aria-label="Only commits that changed this file or folder" maxLength={500} {...text} />
      <div className="git-log-dates">
        <label>From<input type="date" value={value.since} max={value.until || undefined} onChange={set("since")} /></label>
        <label>To<input type="date" value={value.until} min={value.since || undefined} onChange={set("until")} /></label>
      </div>
      <button type="button" onClick={() => onChange(NO_FILTER)}>Clear filters</button>
    </div>
  );
}
