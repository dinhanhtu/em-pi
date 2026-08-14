import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { execSync } from "child_process";

const FORCE_PUSH_RE = /\bgit\s+push\b[^;&|\n]*\s(--force(?:-with-lease|-if-includes)?|-f)\b/;
const NO_VERIFY_RE = /\bgit\s+(?:commit|push|merge)\b[^;&|\n]*--no-verify\b/;
const RESET_HARD_RE = /\bgit\s+reset\s+--hard\b/;
const BRANCH_DELETE_RE = /\bgit\s+branch\s+(-D\b|--delete\s+--force|--force\s+--delete)/;
const RM_ROOT_RE = /\brm\s+-[a-zA-Z]*[rR][a-zA-Z]*f\s+\/(?:\s|$)/;
const RM_RF_RE = /\brm\s+-[a-zA-Z]*[rR][a-zA-Z]*f\b/;

const MAIN_BRANCHES = /^(main|master|develop|development|trunk|release([/-].*)?|prod(uction)?([/-].*)?)$/i;

function isForceToMain(cmd: string): boolean {
  if (!FORCE_PUSH_RE.test(cmd)) return false;
  const m = cmd.match(/git\s+push\b([^;&|\n]*)/);
  if (!m) return false;
  const args = (m[1] ?? "").trim().split(/\s+/).filter((a) => !a.startsWith("-"));
  // args[0] = remote, args[1] = branch (or refspec)
  const branch = args[1] ?? "";
  const refBranch = branch.includes(":") ? (branch.split(":").pop() ?? "") : branch;
  return !refBranch || MAIN_BRANCHES.test(refBranch.replace(/^refs\/heads\//, ""));
}

function hasUncommittedChanges(cwd: string): boolean {
  try {
    const out = execSync("git status --porcelain 2>/dev/null", { cwd }).toString().trim();
    return out.length > 0;
  } catch {
    return false;
  }
}

export default function emSafety(pi: ExtensionAPI): void {
  pi.on("tool_call", async (event, ctx) => {
    if (event.toolName !== "bash") return;

    const cmd = String(event.input?.command ?? "");
    const cwd = process.cwd();

    // Absolute block: rm -rf /
    if (RM_ROOT_RE.test(cmd)) {
      return { block: true, reason: "Blocked: rm -rf / or similar root-filesystem wipe." };
    }

    // Absolute block: force-push to main/master
    if (isForceToMain(cmd)) {
      return { block: true, reason: "Blocked: force-push to a protected branch (main/master/develop/trunk). Push to a feature branch instead." };
    }

    // Warn + confirm (interactive) or block (headless): --no-verify
    if (NO_VERIFY_RE.test(cmd)) {
      if (ctx.hasUI) {
        const ok = await ctx.ui.confirm(
          "Skip git hooks?",
          `The command uses --no-verify which bypasses pre-commit/pre-push hooks:\n\n${cmd}\n\nThis may allow broken or insecure code to be committed. Proceed?`
        );
        if (!ok) return { block: true, reason: "Blocked by user: --no-verify skipped." };
      } else {
        return { block: true, reason: "Blocked: --no-verify is not allowed in headless/auto-approve mode." };
      }
    }

    // Warn + confirm: git reset --hard with uncommitted changes
    if (RESET_HARD_RE.test(cmd) && hasUncommittedChanges(cwd)) {
      if (ctx.hasUI) {
        const ok = await ctx.ui.confirm(
          "Discard uncommitted changes?",
          `git reset --hard will permanently discard all uncommitted changes in ${cwd}.\n\nProceed?`
        );
        if (!ok) return { block: true, reason: "Blocked by user: git reset --hard cancelled." };
      } else {
        return { block: true, reason: "Blocked: git reset --hard with uncommitted changes is not allowed in headless mode. Stash first." };
      }
    }

    // Warn + confirm: rm -rf (non-root)
    if (RM_RF_RE.test(cmd) && !RM_ROOT_RE.test(cmd)) {
      if (ctx.hasUI) {
        const ok = await ctx.ui.confirm(
          "Recursive force-remove?",
          `This command will recursively and permanently delete files:\n\n${cmd}\n\nProceed?`
        );
        if (!ok) return { block: true, reason: "Blocked by user: rm -rf cancelled." };
      }
      // In headless/yolo mode: allow but notify
      ctx.ui?.notify(`⚠ rm -rf executing: ${cmd}`, "warning");
    }

    // Warn + confirm: force-delete branch
    if (BRANCH_DELETE_RE.test(cmd)) {
      if (ctx.hasUI) {
        const ok = await ctx.ui.confirm(
          "Force-delete branch?",
          `This command force-deletes a git branch:\n\n${cmd}\n\nProceed?`
        );
        if (!ok) return { block: true, reason: "Blocked by user: branch force-delete cancelled." };
      }
    }
  });
}
