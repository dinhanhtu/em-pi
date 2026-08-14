import { spawnSync } from "child_process";
import { existsSync, readFileSync } from "fs";
import { join } from "path";

// ── em server port discovery ──────────────────────────────────────────────────
// Reads the SQLite registry at ~/.ai-workspace/data/registry.db via em CLI.
// Falls back to scanning .ai-workspace/em-server.log for the last bound port.
export function findEmPort(cwd: string): number | null {
  // Fast path: ask em directly
  const r = spawnSync("em", ["tasks", "--json", "--root", cwd], {
    encoding: "utf-8",
    timeout: 3000,
  });
  // If it works, server is up — extract port from .ai-workspace/.port if present
  const portFile = join(cwd, ".ai-workspace", ".port");
  if (existsSync(portFile)) {
    const p = parseInt(readFileSync(portFile, "utf-8").trim(), 10);
    if (!isNaN(p)) return p;
  }
  // Try log file
  const log = join(cwd, ".ai-workspace", "em-server.log");
  if (existsSync(log)) {
    const tail = readFileSync(log, "utf-8").split("\n").slice(-50).join("\n");
    const m = tail.match(/listening on.*:(\d{4,5})/i) ?? tail.match(/:(\d{4,5})/);
    if (m?.[1]) return parseInt(m[1], 10);
  }
  return null;
}

export function emGet(cwd: string, path: string): { ok: boolean; body: string; status: number } {
  const port = findEmPort(cwd);
  if (!port) return { ok: false, body: "em server not running — start with: em start", status: 0 };
  const r = spawnSync("curl", ["-s", "-w", "\n__STATUS__%{http_code}", `http://127.0.0.1:${port}/api${path}`], {
    encoding: "utf-8",
    timeout: 10000,
  });
  const raw = r.stdout ?? "";
  const m = raw.match(/\n__STATUS__(\d+)$/);
  const status = m?.[1] ? parseInt(m[1], 10) : 0;
  const body = m?.[1] ? raw.slice(0, raw.lastIndexOf("\n__STATUS__")).trim() : raw.trim();
  return { ok: status >= 200 && status < 300, body, status };
}

export function emPost(cwd: string, path: string, payload: object): { ok: boolean; body: string; status: number } {
  const port = findEmPort(cwd);
  if (!port) return { ok: false, body: "em server not running — start with: em start", status: 0 };
  const r = spawnSync(
    "curl",
    ["-s", "-w", "\n__STATUS__%{http_code}", "-X", "POST",
     "-H", "Content-Type: application/json",
     "-d", JSON.stringify(payload),
     `http://127.0.0.1:${port}/api${path}`],
    { encoding: "utf-8", timeout: 30000 },
  );
  const raw = r.stdout ?? "";
  const m = raw.match(/\n__STATUS__(\d+)$/);
  const status = m?.[1] ? parseInt(m[1], 10) : 0;
  const body = m?.[1] ? raw.slice(0, raw.lastIndexOf("\n__STATUS__")).trim() : raw.trim();
  return { ok: status >= 200 && status < 300, body, status };
}

export function emPatch(cwd: string, path: string, payload: object): { ok: boolean; body: string; status: number } {
  const port = findEmPort(cwd);
  if (!port) return { ok: false, body: "em server not running — start with: em start", status: 0 };
  const r = spawnSync(
    "curl",
    ["-s", "-w", "\n__STATUS__%{http_code}", "-X", "PATCH",
     "-H", "Content-Type: application/json",
     "-d", JSON.stringify(payload),
     `http://127.0.0.1:${port}/api${path}`],
    { encoding: "utf-8", timeout: 10000 },
  );
  const raw = r.stdout ?? "";
  const m = raw.match(/\n__STATUS__(\d+)$/);
  const status = m?.[1] ? parseInt(m[1], 10) : 0;
  const body = m?.[1] ? raw.slice(0, raw.lastIndexOf("\n__STATUS__")).trim() : raw.trim();
  return { ok: status >= 200 && status < 300, body, status };
}

export function text(t: string) {
  return { content: [{ type: "text" as const, text: t }], details: undefined };
}
