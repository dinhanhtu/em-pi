// What an omp pane's own screen says it is waiting on. omp's status area lists its background jobs
// ("waiting on 2 jobs", then one row per job: ⟨bash⟩ label  done 4 /25  19m53s); the session log has no trace of a job's progress, so the screen is the only source.

export interface PaneJob {
  kind: string; // bash, task, eval...
  label: string;
  done: number | null;
  total: number | null;
  elapsed: string; // as omp prints it, "19m53s"
}

const HEADER = /waiting on \d+ jobs?\b/i;
const ROW = /\u27e8([^\u27e9]+)\u27e9\s+(.+)$/u;
// omp drops the units that have run out: "31m1s", then "1h" at the hour, "1h2m" after.
const ELAPSED = /\s(\d+h(?:\d+m)?(?:\d+s)?|\d+m(?:\d+s)?|\d+s)\s*$/;
const DONE = /\bdone\s+(\d+)\s*\/\s*(\d+)/i;
const BAR_COUNT = /(\d+)\s*\/\s*(\d+)\s*$/;
const NEAR_BOTTOM = 14; // lines: an old header in scrollback must not count

/** Pure: the jobs listed under the newest "waiting on N jobs" line, when it is near the bottom of the screen. */
export function jobsOnScreen(screen: string): PaneJob[] {
  const lines = screen.split("\n");
  let at = -1;
  for (let i = lines.length - 1; i >= 0; i--) if (HEADER.test(lines[i]!)) { at = i; break; }
  if (at < 0 || lines.slice(at).filter((l) => l.trim()).length > NEAR_BOTTOM) return [];
  const jobs: PaneJob[] = [];
  for (let i = at + 1; i < lines.length && lines[i]!.trim(); i++) {
    const m = ROW.exec(lines[i]!);
    if (!m) continue;
    const elapsed = ELAPSED.exec(m[2]!)?.[1] ?? "";
    const body = (elapsed ? m[2]!.slice(0, m[2]!.lastIndexOf(elapsed)) : m[2]!).trim();
    const bar = BAR_COUNT.exec(lines[i + 1] ?? "");
    const count = DONE.exec(body) ?? (bar && !ROW.test(lines[i + 1]!) ? bar : null);
    const label = body.replace(DONE, "").trim().split(/\s{2,}/)[0]!;
    jobs.push({ kind: m[1]!, label, done: count ? Number(count[1]) : null, total: count ? Number(count[2]) : null, elapsed });
  }
  return jobs;
}
