// The Pi's client bundle, kept on this PC's disk. The Pi can be on a link that carries a few KB/s, so fetching the
// 3 MB wasm module takes minutes: kept only in memory it was fetched again after every restart of this server.
// A bundle's path carries a hash of its bytes, so a file under it never goes stale and needs no expiry.

import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const TYPES: Record<string, string> = { wasm: "application/wasm", js: "text/javascript; charset=utf-8" };

function dir(): string {
  return process.env.EM_PI_BUNDLE_DIR || join(process.env.XDG_CACHE_HOME || join(homedir(), ".cache"), "em-pi", "pi-bundle");
}

/** `/pi/dx/<hash>/snippets/a.js` → `<hash>__snippets__a.js`: one flat file name per bundle path. */
function fileOf(pathname: string): string {
  return join(dir(), pathname.replace(/^\/pi\/dx\//, "").replace(/\//g, "__"));
}

export type Kept = { body: Uint8Array<ArrayBuffer>; type: string };

export function keptBundle(pathname: string): Kept | null {
  const file = fileOf(pathname);
  if (!existsSync(file)) return null;
  const type = TYPES[pathname.split(".").pop() ?? ""] ?? "application/octet-stream";
  return { body: new Uint8Array(readFileSync(file)), type };
}

/** Written beside the target and renamed in, so a crash mid-write never leaves a short file that reads as whole. */
export function keepBundle(pathname: string, body: Uint8Array): void {
  mkdirSync(dir(), { recursive: true });
  const file = fileOf(pathname);
  const part = `${file}.part`;
  writeFileSync(part, body);
  renameSync(part, file);
}

/** A deploy changes the hash and strands the last one's files; drop every file that is not under `hash`. */
export function pruneBundles(hash: string): void {
  if (!existsSync(dir())) return;
  for (const name of readdirSync(dir())) if (!name.startsWith(`${hash}__`)) rmSync(join(dir(), name), { force: true });
}
