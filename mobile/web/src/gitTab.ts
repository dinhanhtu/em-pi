export type GitTab = "changes" | "history" | "docs";

export const GIT_TAB_KEY = "em-pi.git.tab";

/** A stored value from an older or hand-edited browser falls back to Changes instead of rendering nothing. */
export const parseGitTab = (v: string): GitTab => (v === "history" || v === "docs" ? v : "changes");

/** The branch bar's History and Docs buttons double as "back to Changes" while their tab is open. */
export const toggleGitTab = (current: GitTab, pressed: Exclude<GitTab, "changes">): GitTab =>
  current === pressed ? "changes" : pressed;
