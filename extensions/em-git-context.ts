import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { execSync } from "child_process";

function getGitContext(cwd: string): string | null {
  try {
    const branch = execSync("git rev-parse --abbrev-ref HEAD 2>/dev/null", { cwd }).toString().trim();
    if (!branch || branch === "HEAD") return null;

    const mainBranch = execSync(
      "git symbolic-ref refs/remotes/origin/HEAD 2>/dev/null | sed 's|refs/remotes/origin/||'",
      { cwd }
    ).toString().trim() || "main";

    const status = execSync("git status --short 2>/dev/null", { cwd }).toString().trim();
    const log = execSync("git log --oneline -5 2>/dev/null", { cwd }).toString().trim();

    const parts = [
      `Current branch: ${branch}`,
      `Main branch (for PRs): ${mainBranch}`,
      `\nGit status:\n${status || "(clean)"}`,
    ];
    if (log) parts.push(`\nRecent commits:\n${log}`);
    return parts.join("\n");
  } catch {
    return null;
  }
}

/** The snapshot is dated because it stays in the transcript while the tree keeps changing; the date is what tells the model it may be stale. */
export function formatGitContext(context: string, now: Date): string {
  const at = now.toTimeString().slice(0, 5);
  return `gitStatus (snapshot at ${at}; run git status for the current state): ${context}`;
}

export default function gitContext(pi: ExtensionAPI): void {
  let injected = false;

  pi.on("before_agent_start", async (_event, _ctx) => {
    if (injected) return;
    injected = true;
    const context = getGitContext(process.cwd());
    if (!context) return;
    return {
      message: {
        customType: "git-context",
        content: formatGitContext(context, new Date()),
        display: true,
        details: context,
      },
    };
  });

  // Re-inject git context after compaction so it survives in the new context window. Compaction usually ends while the agent
  // is idle, and a user message would start a model turn nobody asked for; a next-turn message rides along with the next prompt.
  pi.on("session_compact", async () => {
    const context = getGitContext(process.cwd());
    if (!context) return;
    pi.sendMessage(
      { customType: "git-context", content: formatGitContext(context, new Date()), display: false, details: context },
      { deliverAs: "nextTurn" },
    );
  });
}
