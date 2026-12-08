import type { Project } from "./types.ts";

export const RECENT_PROJECTS_KEY = "em-pi.projects.recent";
export const RECENT_PROJECTS_MAX = 6;

/** Puts up to 6 recently opened projects first (newest first, marked `recent`), keeping server order for the rest. */
export function orderProjects(projects: readonly Project[], recent: readonly string[]): { project: Project; recent: boolean }[] {
  const byName = new Map(projects.map((p) => [p.name, p]));
  const picked = [...new Set(recent.filter((n) => byName.has(n)))].slice(0, RECENT_PROJECTS_MAX);
  if (picked.length === 0) return projects.map((project) => ({ project, recent: false }));
  const promoted = new Set(picked);
  return [
    ...picked.map((n) => ({ project: byName.get(n)!, recent: true })),
    ...projects.filter((p) => !promoted.has(p.name)).map((project) => ({ project, recent: false })),
  ];
}
