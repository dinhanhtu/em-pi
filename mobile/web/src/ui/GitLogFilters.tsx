import type { LogFilter } from "../git.ts";
import { NO_FILTER } from "../git.ts";
import { SearchField } from "./SearchField.tsx";

/** The history's filters: text, a file or folder, and a first and last day. Changes are applied by the parent after a pause. */
/** `count` is how many commits the applied filter found and `names` the authors and subjects loaded: both feed the completions. */
export function GitLogFilters({ value, onChange, count, names }: { value: LogFilter; onChange: (next: LogFilter) => void; count: number; names: () => readonly string[] }) {
  const set = (key: keyof LogFilter) => (e: { target: { value: string } }) => onChange({ ...value, [key]: e.target.value });
  const setText = (key: keyof LogFilter) => (v: string) => onChange({ ...value, [key]: v });
  const text = { autoCapitalize: "none", autoCorrect: "off", spellCheck: false } as const;
  return (
    <div className="git-log-filters">
      <SearchField type="search" value={value.query} onValue={setText("query")} count={count} names={names} storeKey="search-recent:git-log" placeholder="Search message or author" aria-label="Search commits by message or author" maxLength={200} {...text} />
      <SearchField type="text" className="field" value={value.path} onValue={setText("path")} count={count} storeKey="search-recent:git-log-path" placeholder="File or folder, e.g. mobile/git-log.ts" aria-label="Only commits that changed this file or folder" maxLength={500} {...text} />
      <div className="git-log-dates">
        <label>From<input type="date" value={value.since} max={value.until || undefined} onChange={set("since")} /></label>
        <label>To<input type="date" value={value.until} min={value.since || undefined} onChange={set("until")} /></label>
      </div>
      <button type="button" onClick={() => onChange(NO_FILTER)}>Clear filters</button>
    </div>
  );
}
