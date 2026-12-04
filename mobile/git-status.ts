// `git status --porcelain=v2 --branch -z`, read into a branch line and a file list. Pure, so it is tested on its own.

export interface GitFile {
  path: string;
  /** The old name of a rename or copy. */
  from?: string;
  /** Status letters, "." for none: the index (staged) side and the working tree side. */
  index: string;
  worktree: string;
  untracked?: boolean;
  conflict?: boolean;
}

export interface GitStatus {
  /** null on a detached HEAD. */
  branch: string | null;
  /** The commit HEAD is on (short), or null before the first commit. */
  head: string | null;
  upstream: string | null;
  ahead: number;
  behind: number;
  files: GitFile[];
}

export function parseStatus(raw: string): GitStatus {
  const out: GitStatus = { branch: null, head: null, upstream: null, ahead: 0, behind: 0, files: [] };
  const parts = raw.split("\0");
  for (let i = 0; i < parts.length; i++) {
    const line = parts[i]!;
    if (line.startsWith("# branch.oid ")) {
      const oid = line.slice(13);
      out.head = oid === "(initial)" ? null : oid.slice(0, 8);
    } else if (line.startsWith("# branch.head ")) {
      const name = line.slice(14);
      out.branch = name === "(detached)" ? null : name;
    } else if (line.startsWith("# branch.upstream ")) out.upstream = line.slice(18);
    else if (line.startsWith("# branch.ab ")) {
      const m = /^\+(\d+) -(\d+)$/.exec(line.slice(12));
      if (m) [out.ahead, out.behind] = [Number(m[1]), Number(m[2])];
    } else if (line.startsWith("? ")) out.files.push({ path: line.slice(2), index: ".", worktree: "?", untracked: true });
    else if (line.startsWith("1 ")) {
      const f = line.split(" ");
      out.files.push({ path: f.slice(8).join(" "), index: f[1]![0]!, worktree: f[1]![1]! });
    } else if (line.startsWith("2 ")) {
      const f = line.split(" ");
      out.files.push({ path: f.slice(9).join(" "), from: parts[++i], index: f[1]![0]!, worktree: f[1]![1]! });
    } else if (line.startsWith("u ")) {
      const f = line.split(" ");
      out.files.push({ path: f.slice(10).join(" "), index: f[1]![0]!, worktree: f[1]![1]!, conflict: true });
    }
  }
  return out;
}
