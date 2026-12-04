import { useState } from "react";
import { usePoll } from "../hooks.ts";
import type { GitBranch } from "../types.ts";

/** Local branches, newest first: tap one to switch, or name a new one to create from where HEAD is. */
export function GitBranches({ base, busy, onSwitch, onCreate }: { base: string; busy: boolean; onSwitch: (name: string) => void; onCreate: (name: string) => void }) {
  const list = usePoll<{ branches: GitBranch[] }>(`${base}/branches`);
  const [name, setName] = useState("");
  return (
    <section className="git-branches" aria-label="Branches">
      <form onSubmit={(e) => { e.preventDefault(); if (name.trim()) onCreate(name.trim()); }}>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="New branch name" aria-label="New branch name" autoCapitalize="none" autoCorrect="off" spellCheck={false} />
        <button type="submit" disabled={busy || !name.trim()}>Create</button>
      </form>
      {list.error && <div className="error" role="alert">{list.error}</div>}
      {list.data?.branches.map((b) => (
        <button key={b.name} className="git-branch" disabled={busy || b.current} aria-current={b.current ? "true" : undefined} onClick={() => onSwitch(b.name)}>
          <span>{b.name}</span>
          <small>{b.current ? "current" : (b.upstream ?? "")}</small>
        </button>
      ))}
    </section>
  );
}
