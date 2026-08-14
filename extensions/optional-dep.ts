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
 */
export async function isInstalled(specifier: string): Promise<boolean> {
  try {
    await import(specifier);
    return true;
  } catch {
    return false;
  }
}
