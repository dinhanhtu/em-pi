/**
 * Presence probe for optional peer packages.
 *
 * Static import cannot work here: these are optional peers that are absent by
 * design (the user installs them globally on demand), so a static import would
 * make the extension fail to load rather than report the package as missing.
 *
 * The specifier is typed `string` rather than a literal for the same reason —
 * a literal would make `tsc` demand type declarations for a package we only
 * ever test for existence and never call into.
 *
 * Fallback: probe Pi's global npm store (~/.pi/agent/npm/node_modules) and the
 * omp store (~/.omp/agent/npm/node_modules) so packages installed with
 * `pi install npm:<pkg>` are found regardless of the cwd. The probe reads
 * the package's own exports map to build a `file://` URL for `import()`,
 * because `createRequire` is CJS-only and won't satisfy ESM-only `exports`.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const LOCAL_NODE_MODULES = resolve(dirname(fileURLToPath(import.meta.url)), "../node_modules");

export const PI_STORES: readonly string[] = [
  LOCAL_NODE_MODULES,
  join(homedir(), ".omp", "plugins", "node_modules"),
  join(homedir(), ".omp", "agent", "npm", "node_modules"),
  join(homedir(), ".pi", "agent", "npm", "node_modules"),
];

const MODULE_EXTS = [".ts", ".js", ".mjs", ".cjs"] as const;
const IS_MODULE_EXT: Record<string, true> = {
  ".ts": true,
  ".js": true,
  ".mjs": true,
  ".cjs": true,
};

function resolveEntryCandidate(baseDir: string, rel: string): string | null {
  const candidate = join(baseDir, rel);
  if (!existsSync(candidate)) return null;
  try {
    if (!statSync(candidate).isDirectory()) return candidate;
    for (const ext of MODULE_EXTS) {
      const idx = join(candidate, `index${ext}`);
      if (existsSync(idx)) return idx;
    }
    for (const child of readdirSync(candidate).sort()) {
      if (IS_MODULE_EXT[extname(child)] && !/\.d\.[mc]?ts$/.test(child)) {
        return join(candidate, child);
      }
    }
  } catch {
    return null;
  }
  return null;
}

export function resolvePackageRoot(
  specifier: string,
  stores: readonly string[] = PI_STORES,
): string | null {
  for (const store of stores) {
    const pkgRoot = join(store, specifier);
    if (existsSync(join(pkgRoot, "package.json"))) return pkgRoot;
  }
  return null;
}

interface PackageManifest {
  main?: unknown;
  exports?: unknown;
  omp?: { extensions?: unknown };
  pi?: { extensions?: unknown };
}

export function resolveStoreEntry(store: string, specifier: string): string | null {
  const pkgRoot = join(store, specifier);
  const pkgPath = join(pkgRoot, "package.json");
  if (!existsSync(pkgPath)) return null;
  try {
    const pkg = JSON.parse(readFileSync(pkgPath, "utf-8")) as PackageManifest;
    if (!pkg || typeof pkg !== "object") return null;
    if (pkg.exports && typeof pkg.exports === "object" && "." in pkg.exports) {
      const exp = pkg.exports["."];
      if (exp && typeof exp === "object") {
        const imp =
          ("import" in exp && typeof exp.import === "string" && exp.import) ||
          ("default" in exp && typeof exp.default === "string" && exp.default);
        if (imp) {
          const found = resolveEntryCandidate(pkgRoot, imp);
          if (found) return found;
        }
      } else if (typeof exp === "string") {
        const found = resolveEntryCandidate(pkgRoot, exp);
        if (found) return found;
      }
    }
    if (typeof pkg.main === "string") {
      const found = resolveEntryCandidate(pkgRoot, pkg.main);
      if (found) return found;
    }
    // Extension-only packages (omp-designer, pi-lsp, pi-behavior-control) declare
    // entrypoints under `omp.extensions` or `pi.extensions` instead of `main`/`exports`.
    for (const manifest of [pkg.omp, pkg.pi]) {
      if (!manifest || typeof manifest !== "object") continue;
      if (!Array.isArray(manifest.extensions)) continue;
      for (const rel of manifest.extensions) {
        if (typeof rel !== "string") continue;
        const found = resolveEntryCandidate(pkgRoot, rel);
        if (found) return found;
      }
    }
  } catch {
    // unreadable package.json — skip
  }
  return null;
}

export async function isInstalled(
  specifier: string,
  stores?: readonly string[],
): Promise<boolean> {
  if (!stores) {
    try {
      await import(specifier);
      return true;
    } catch {
      // fall through to store probe
    }
  }
  for (const store of stores ?? PI_STORES) {
    if (resolveStoreEntry(store, specifier)) return true;
  }
  return false;
}

// No-op factory export — keeps omp's extension loader from warning that this
// utility module lacks a factory function. The real API surface is isInstalled().
export default function optionalDep(): void {}

