export interface GitFile {
  path: string;
  from?: string;
  index: string;
  worktree: string;
  untracked?: boolean;
  conflict?: boolean;
}

export interface GitRemote {
  name: string;
  url: string;
}
export interface GitAuthor {
  name: string;
  email: string;
}

export interface GitRepo {
  root: string;
  name: string;
  branch: string | null;
  head: string | null;
  upstream: string | null;
  ahead: number;
  behind: number;
  files: GitFile[];
  remotes?: GitRemote[];
  /** The identity git commits with here, or null when neither user.name nor user.email is set. */
  author?: GitAuthor | null;
}

export interface GitCommit {
  hash: string;
  short: string;
  author: string;
  date: string;
  refs: string[];
  subject: string;
}

export interface GitCommitFile {
  path: string;
  from?: string;
  status: string;
}

export interface GitCommitDetail extends GitCommit {
  body: string;
  files: GitCommitFile[];
}

export interface GitBranch {
  name: string;
  current: boolean;
  upstream: string | null;
}
