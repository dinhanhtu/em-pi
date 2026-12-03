// What to start in a pane when the agent there is stopped and replaced. "restart" replays the original
// arguments; "new" and "resume" must not replay a session pick (--resume <id>, --session-id) or an opening
// prompt, so they keep only the flags that decide how the agent behaves, and "resume" adds --continue
// (the most recent session in that directory: omp, claude and agy all take it).

export type Relaunch = "restart" | "new" | "resume";

const KEEP_VALUE = new Set(["--approval-mode", "--permission-mode", "--mode", "--model", "--effort", "--thinking", "--profile", "--session-dir"]);
const KEEP_FLAG = new Set(["--dangerously-skip-permissions"]);

/** Arguments to start the agent with, from the ones it was started with (without its own name). */
export function relaunchArgs(args: string[], mode: Relaunch): string[] {
  if (mode === "restart") return args;
  const out: string[] = [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i]!;
    if (KEEP_FLAG.has(a)) out.push(a);
    else if (KEEP_VALUE.has(a)) {
      out.push(a);
      const next = args[i + 1];
      if (next !== undefined && !next.startsWith("-")) out.push(next), i++;
    } else if (KEEP_VALUE.has(a.split("=", 1)[0]!) && a.includes("=")) out.push(a);
  }
  return mode === "resume" ? [...out, "--continue"] : out;
}
