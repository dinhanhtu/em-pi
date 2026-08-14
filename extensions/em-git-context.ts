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
        content: `gitStatus: ${context}`,
        display: true,
        details: context,
      },
    };
  });

  // Re-inject git context after compaction so it survives in the new context window.
  pi.on("session_compact", async (_event, ctx) => {
    const context = getGitContext(process.cwd());
    if (!context) return;
    await pi.sendUserMessage(`gitStatus: ${context}`, { deliverAs: "steer" });
  });
}
