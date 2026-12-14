export interface GitFile {
  path: string;
  from?: string;
  index: string;
  worktree: string;
  untracked?: boolean;
  conflict?: boolean;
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
