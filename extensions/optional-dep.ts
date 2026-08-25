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
import { readFileSync, existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const PI_STORES = [
  join(homedir(), ".omp", "agent", "npm", "node_modules"),
  join(homedir(), ".pi", "agent", "npm", "node_modules"),
];

/** Resolve the main entry path for a package inside a Pi/omp store directory. */
function resolveStoreEntry(store: string, specifier: string): string | null {
  const pkgPath = join(store, specifier, "package.json");
  if (!existsSync(pkgPath)) return null;
  try {
    const pkg = JSON.parse(readFileSync(pkgPath, "utf-8")) as Record<string, unknown>;
    const exp = (pkg["exports"] as Record<string, unknown> | undefined)?.["."] as
      | Record<string, unknown>
      | string
      | undefined;
    if (typeof exp === "object" && exp !== null) {
      const imp = exp["import"] ?? exp["default"];
      if (typeof imp === "string") return join(store, specifier, imp);
    } else if (typeof exp === "string") {
      return join(store, specifier, exp);
    }
    if (typeof pkg["main"] === "string") return join(store, specifier, pkg["main"]);
  } catch {
    // unreadable package.json — skip
  }
  return null;
}

export async function isInstalled(specifier: string): Promise<boolean> {
  // 1. Standard Node resolution (covers local node_modules and anything on NODE_PATH)
  // dynamic import is intentional: these are optional peers absent by design
  try {
    await import(specifier);
    return true;
  } catch {
    // fall through to Pi store probe
  }
  // 2. Pi / omp global store (packages installed with `pi install npm:<pkg>`)
  for (const store of PI_STORES) {
    const entry = resolveStoreEntry(store, specifier);
    if (!entry) continue;
    try {
      await import("file://" + entry);
      return true;
    } catch {
      // not loadable from this store
    }
  }
  return false;
}

// No-op factory export — keeps omp's extension loader from warning that this
// utility module lacks a factory function. The real API surface is isInstalled().
export default function optionalDep(): void {}

