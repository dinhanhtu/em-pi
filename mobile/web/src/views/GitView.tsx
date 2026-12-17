import { useRef, useState } from "react";
import { post } from "../api.ts";
import { gitTabScrollKey } from "../docMemory.ts";
import { authorLine, branchLine, filterGitFiles, gitSections, remoteUrls } from "../git.ts";
import { GIT_TAB_KEY, parseGitTab, toggleGitTab } from "../gitTab.ts";
import { usePoll, useScrollTarget, useStoredText } from "../hooks.ts";
import { go, paneHash } from "../router.ts";
import type { GitRepo } from "../types.ts";
import { GitCommit } from "../ui/GitCommit.tsx";
import { CopyButton } from "../ui/CopyButton.tsx";
import { GitBranches } from "../ui/GitBranches.tsx";
import { GitDocs } from "../ui/GitDocs.tsx";
import { GitFiles } from "../ui/GitFiles.tsx";
import { SearchField } from "../ui/SearchField.tsx";
import { pathCandidates } from "../ui/ghostList.ts";
import { GitLog } from "../ui/GitLog.tsx";
import { useAsk } from "../ui/AskBox.tsx";
import { BackIcon } from "../ui/icons.tsx";

const SEARCH_FROM = 8;

/** The pane's project as git sees it: branch, what is staged, what is not, and the buttons to move files between. */
export function GitView({ id }: { id: string }) {
  const base = `/api/panes/${encodeURIComponent(id)}/git`;
  const repo = usePoll<{ repo: GitRepo | null }>(base, 4000);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  // The usage log showed History tapped on almost every visit (184 taps for 31 Git views in a week), so the tab is remembered.
  const [storedTab, setStoredTab] = useStoredText(GIT_TAB_KEY, "changes");
  const tab = parseGitTab(storedTab);
  const history = tab === "history";
  const docs = tab === "docs";
  const [query, setQuery] = useState("");
  const r = repo.data?.repo ?? null;

  const [note, setNote] = useState<string | null>(null);
  const { ask, node } = useAsk();
  const body = useRef<HTMLDivElement | null>(null);
  const filtering = query.trim() !== "";
  const shownFiles = r ? filterGitFiles(r.files, query) : [];
  const s = r ? gitSections(shownFiles) : null;
  useScrollTarget(body, !docs && r && s ? gitTabScrollKey(base, tab === "history" ? "history" : "changes") : null, { resetOnNull: false });

  /** Sends one action; true when git did it. */
  const run = async (body: object, done?: (r: { commit?: string }) => void): Promise<boolean> => {
    setBusy(true);
    setError(null);
    setNote(null);
    try {
      const answer = await post<{ ok: boolean; commit?: string; message?: string }>(base, body);
      if (answer.message) setNote(answer.message);
      done?.(answer);
      return true;
    } catch (err) {
      setError((err as Error).message);
      return false;
    } finally {
      setBusy(false);
      repo.reload();
    }
  };
  const move = (action: "stage" | "unstage") => (path: string) => void run({ action, paths: [path] });
  // A switch rewrites the files an agent in this project is reading and editing.
  const switchTo = async (branch: string) => {
    if (await ask(`Switch to ${branch}? An agent working in this project will see its files change.`, "switch the branch")) void run({ action: "switch", branch }, () => setPicking(false));
  };

  const sync = async (action: "push" | "pull") => {
    if (!r) return;
    // Both change something outside this phone: a pull rewrites files an agent may be reading, a push publishes commits.
    const question = action === "pull" ? `Pull ${r.upstream ?? "the upstream"} into ${r.branch}? An agent working in this project will see its files change.` : `Push ${r.branch} to ${r.upstream ?? "origin"}?`;
    if (await ask(question, action === "pull" ? "pull the branch" : "push the branch")) void run({ action });
  };

  return (
    <div className="pane">
      <header className="topbar">
        <button className="icon-btn" aria-label="Back to pane" onClick={() => go(paneHash(id))}><BackIcon /></button>
        <h1>Git<small>{r?.name ?? id}</small></h1>
      </header>
      {(error || repo.error) && <div className="error git-error" role="alert">{error ?? repo.error}</div>}
      {note && <div className="notice git-note" role="status">{note}</div>}
      {repo.data && !r && <div className="notice">This pane is not in a git repository.</div>}
      {!repo.data && !repo.error && <div className="notice">Reading the repository…</div>}
      {r && s && (
        <div className="git-body" ref={body}>
          <div className="git-branch-bar">
            <strong>{branchLine(r)}</strong>
            <button aria-expanded={history} onClick={() => setStoredTab(toggleGitTab(tab, "history"))}>{history ? "Changes" : "History"}</button>
            <button aria-expanded={docs} onClick={() => setStoredTab(toggleGitTab(tab, "docs"))}>{docs ? "Changes" : "Docs"}</button>
            <button aria-expanded={picking} onClick={() => setPicking(!picking)}>{picking ? "Close" : "Branches"}</button>
          </div>
          {r.remotes && (
            <div className="git-remotes sub">
              {remoteUrls(r.remotes)}
              {r.remotes.length > 0 && <CopyButton className="git-meta-copy" label="Copy url" text={() => r.remotes!.map((x) => x.url).join("\n")} onError={(m) => setError(m)} />}
            </div>
          )}
          {r.author && (r.author.name || r.author.email) && (
            <div className="git-remotes sub" title="The identity git commits with here">
              commits as {authorLine(r.author)}
              <CopyButton className="git-meta-copy" label="Copy" text={() => authorLine(r.author!)} onError={(m) => setError(m)} />
            </div>
          )}
          <div className="git-sync">
            <button disabled={busy} onClick={() => void run({ action: "fetch" })}>Fetch</button>
            <button data-track="Pull" disabled={busy || !r.branch} onClick={() => sync("pull")}>Pull{r.behind ? ` ↓${r.behind}` : ""}</button>
            <button data-track="Push" disabled={busy || !r.branch} onClick={() => sync("push")}>Push{r.ahead ? ` ↑${r.ahead}` : ""}</button>
          </div>
          {picking && <GitBranches base={base} busy={busy} onSwitch={switchTo} onCreate={(branch) => void run({ action: "create", branch }, () => setPicking(false))} />}
          {docs ? <GitDocs base={base} scroller={body} /> : history ? <GitLog base={base} /> : <>
          {(r.files.length >= SEARCH_FROM || query !== "") && (
            <div className="find-bar">
              <SearchField
                value={query}
                onValue={setQuery}
                count={shownFiles.length}
                names={() => pathCandidates(r.files.map((f) => f.path))}
                storeKey="search-recent:git-files"
                placeholder="Filter changed files"
                aria-label="Filter changed files"
                autoCapitalize="off"
                autoCorrect="off"
                spellCheck={false}
                onKeyDown={(e) => e.key === "Escape" && setQuery("")}
              />
              {filtering && <span className="find-count" aria-live="polite">{shownFiles.length}/{r.files.length}</span>}
            </div>
          )}
          {!r.files.length && <div className="notice">Nothing to commit, working tree clean.</div>}
          {r.files.length > 0 && filtering && shownFiles.length === 0 && <div className="notice">No changed file matches.</div>}
          <GitFiles title="Conflicts" files={s.conflicts} side="worktree" base={base} busy={busy} actionLabel="Stage" onAct={move("stage")} />
          <GitFiles title="Staged" files={s.staged} side="index" base={base} busy={busy} actionLabel="Unstage" onAct={move("unstage")} onAll={filtering ? undefined : () => void run({ action: "unstage-all" })} allLabel="Unstage all" />
          {!filtering && s.staged.length > 0 && <GitCommit staged={s.staged.length} busy={busy} draftKey={`git-commit:${id}:${r.name}`} paneId={id} onCommit={(message) => run({ action: "commit", message }, (done) => setNote(`Committed ${done.commit ?? ""}`.trim()))} />}
          <GitFiles title="Changes" files={s.changes} side="worktree" base={base} busy={busy} actionLabel="Stage" onAct={move("stage")} onAll={filtering ? undefined : () => void run({ action: "stage-all" })} allLabel="Stage all" />
          <GitFiles title="Untracked" files={s.untracked} side="worktree" base={base} busy={busy} actionLabel="Stage" onAct={move("stage")} onAll={filtering || s.changes.length ? undefined : () => void run({ action: "stage-all" })} allLabel="Stage all" />
          </>}
        </div>
      )}
      {node}
    </div>
  );
}
