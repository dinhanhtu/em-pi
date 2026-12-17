import { useState } from "react";
import { filterBranches } from "../git.ts";
import { usePoll } from "../hooks.ts";
import { SearchField } from "./SearchField.tsx";
import { GhostInput } from "./GhostInput.tsx";
import { fromLists, namePrefixes, pathCandidates } from "./ghostList.ts";
import type { GitBranch } from "../types.ts";

const SEARCH_FROM = 8;

/** Local branches, newest first: tap one to switch, or name a new one to create from where HEAD is. */
export function GitBranches({ base, busy, onSwitch, onCreate }: { base: string; busy: boolean; onSwitch: (name: string) => void; onCreate: (name: string) => void }) {
  const list = usePoll<{ branches: GitBranch[] }>(`${base}/branches`);
  const [name, setName] = useState("");
  const [query, setQuery] = useState("");
  const branches = list.data?.branches ?? [];
  const shown = filterBranches(branches, query);
  const filtering = query.trim() !== "";

  return (
    <section className="git-branches" aria-label="Branches">
      <form onSubmit={(e) => { e.preventDefault(); if (name.trim()) onCreate(name.trim()); }}>
        <GhostInput value={name} onValue={setName} source={(line, signal) => fromLists([namePrefixes(branches.map((b) => b.name))])(line, signal)} placeholder="New branch name" aria-label="New branch name" autoCapitalize="none" autoCorrect="off" spellCheck={false} />
        <button type="submit" disabled={busy || !name.trim()}>Create</button>
      </form>
      {(branches.length > SEARCH_FROM || query !== "") && (
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <SearchField
            value={query}
            onValue={setQuery}
            count={shown.length}
            names={() => pathCandidates(branches.map((b) => b.name))}
            storeKey="search-recent:git-branches"
            placeholder="Filter branches"
            aria-label="Filter branches"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            onKeyDown={(e) => e.key === "Escape" && setQuery("")}
          />
          {filtering && <span className="find-count" aria-live="polite">{shown.length}/{branches.length}</span>}
        </div>
      )}
      {list.error && <div className="error" role="alert">{list.error}</div>}
      {branches.length > 0 && shown.length === 0 && <div className="notice">No branch matches.</div>}
      {shown.map((b) => (
        <button key={b.name} className="git-branch" disabled={busy || b.current} aria-current={b.current ? "true" : undefined} onClick={() => onSwitch(b.name)}>
          <span>{b.name}</span>
          <small>{b.current ? "current" : (b.upstream ?? "")}</small>
        </button>
      ))}
    </section>
  );
}
