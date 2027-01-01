// An agent that runs inside a tmux pane has $TMUX set, and tmux then talks to THAT server's socket and ignores TMUX_TMPDIR.
// `TMUX_TMPDIR=/tmp/x tmux kill-server` therefore kills the person's real server (and every pane on it, agents included).
// A scratch tmux needs an explicit socket (`-L name` / `-S path`) or a cleared `$TMUX`.

const NEEDS_ISOLATION = /^(kill-server|kill-session|killw|kill-window|kill-pane|killp)$/;
const SERVER_WIDE = /^(kill-server|kill-session)$/;
const MUTATING = /^(new-session|new|new-window|neww|split-window|splitw|respawn-pane|respawnp|respawn-window|respawnw|start-server|start)$/;
const TMUX_CALL = /(?:^|[;&|(\n`'"]\s*|\s(?:then|do|exec)\s+)(?:\w+=\S*\s+)*(?:env\s+(?:-\S+\s+|\w+=\S*\s+)*)?tmux\s+([^;&|\n'"`)]*)/g;
const CLEARS_TMUX = /\bunset\s+(?:\S+\s+)*TMUX\b|\benv\s[^;&|\n]*-u\s+TMUX\b|(?:^|[\s;&|(])TMUX=(?=\s|;|$)/m;
const FLAGS_WITH_ARG = "LSfcT";

export function tmuxIsolationBlock(cmd: string, env: Record<string, string | undefined> = process.env): string | null {
  if (!/\btmux\b/.test(cmd)) return null;
  const overrides = /\bTMUX_TMPDIR=/.test(cmd);
  const inTmux = Boolean(env.TMUX) && !CLEARS_TMUX.test(cmd);
  for (const m of cmd.matchAll(TMUX_CALL)) {
    const tokens = (m[1] ?? "").trim().split(/\s+/);
    let explicit = false;
    let i = 0;
    for (let tok = tokens[0]; tok?.startsWith("-"); tok = tokens[++i]) {
      const letter = tok[1] ?? "";
      if (letter === "L" || letter === "S") explicit = true;
      if (tok.length === 2 && FLAGS_WITH_ARG.includes(letter)) i++;
    }
    const sub = tokens[i] ?? "";
    if (explicit) continue;
    const isolated = overrides && !inTmux;
    if (isolated) continue;
    if (SERVER_WIDE.test(sub) || (overrides && (NEEDS_ISOLATION.test(sub) || MUTATING.test(sub)))) {
      return (
        `Blocked: \`tmux ${sub}\` would act on the person's real tmux server. ` +
        (overrides && inTmux
          ? "This shell is inside tmux ($TMUX is set), so tmux ignores TMUX_TMPDIR and uses the live server's socket. "
          : "No private socket is named. ") +
        "For a scratch server use `tmux -L <name> ...` (or `-S <path>`), or prefix the command with `env -u TMUX`."
      );
    }
  }
  return null;
}

// omp loads every file in this directory as an extension and refuses one without a factory; this module is only a library for em-safety.ts.
export default function guardTmux(): void {}
