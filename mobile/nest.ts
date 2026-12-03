// Sub-agents arrive flat, each naming the one that delegated to it; the lists show them as a tree.

/** Flat sub-agents as a tree under `root`: each below the one that delegated to it, or at the top if that one is not in the list. */
export function nestSubs<T extends { id: string; parent?: string; children?: T[] }>(flat: T[], root: string): T[] {
  const ids = new Set(flat.map((s) => s.id));
  const build = (s: T): T => {
    const kids = flat.filter((k) => k.parent === s.id).map(build); // a parent is a path prefix, so this cannot loop
    return kids.length ? { ...s, children: kids } : s;
  };
  return flat.filter((s) => s.parent === root || !ids.has(s.parent ?? "")).map(build);
}
