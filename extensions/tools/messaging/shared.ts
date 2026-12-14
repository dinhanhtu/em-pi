import { spawnSync } from "child_process";
import { writeFileSync, unlinkSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";

export function run(cmd: string, args: string[], timeoutMs = 30_000, signal?: AbortSignal) {
  const r = spawnSync(cmd, args, { encoding: "utf-8", timeout: timeoutMs, signal });
  if (r.error) return { ok: false, out: `Error: ${r.error.message}` };
  const out = [(r.stdout ?? "").trim(), (r.stderr ?? "").trim()].filter(Boolean).join("\n");
  return { ok: r.status === 0, out: out || "(no output)" };
}

/** Write text to a tmp file, run callback with its path, delete the file. */
export function withTmpFile(content: string, cb: (path: string) => { ok: boolean; out: string }) {
  const p = join(tmpdir(), `em-msg-${Date.now()}.txt`);
  writeFileSync(p, content, "utf-8");
  try { return cb(p); } finally { try { unlinkSync(p); } catch { /* ignore */ } }
}
