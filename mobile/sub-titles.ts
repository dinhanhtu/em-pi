// What the native Sessions search needs of a session's sub-agents: their titles, without the rows (most of the list's body).

/** Every title below `children`, at any depth, in the order the tree is read; empty titles are left out. */
export function subTitles(children: { title?: string; children?: unknown[] }[] | undefined): string[] {
  return (children ?? []).flatMap((c) => [...(c.title ? [c.title] : []), ...subTitles(c.children as typeof children)]);
}
