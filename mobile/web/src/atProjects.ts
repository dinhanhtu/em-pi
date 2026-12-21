// "ask to @em-pi ...": typing @ offers the project folders (git ones first), as chips the person taps to finish the name.

export interface AtProject {
  name: string;
  git: boolean;
  open?: number; // panes already working in it
}

const AT = /(^|\s)@([^\s@]*)$/;
const key = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]+/g, ""); // "em pi" and "em-pi" are one name, as the server reads them

/** What follows the @ that ends the text, or null when the text does not end in one. */
export const atPrefix = (text: string): string | null => AT.exec(text)?.[2] ?? null;

/** Projects whose name starts with the prefix, then those with a word that does; projects with a pane open first (a bare @ would otherwise list the alphabet's first six of over a hundred), then git folders ahead of plain ones, nothing once the name is complete. */
export function atMatches(projects: readonly AtProject[], prefix: string, limit = 6): AtProject[] {
  const q = key(prefix);
  const rank = (p: AtProject): number => (key(p.name).startsWith(q) ? 0 : p.name.toLowerCase().split(/[^a-z0-9]+/).some((w) => w.startsWith(q)) ? 1 : 2);
  return projects
    .filter((p) => !p.name.includes("/") && p.name.toLowerCase() !== prefix.toLowerCase() && rank(p) < 2) // a nested folder is not what "ask to @name" names
    .sort((a, b) => rank(a) - rank(b) || Number((b.open ?? 0) > 0) - Number((a.open ?? 0) > 0) || Number(b.git) - Number(a.git) || a.name.localeCompare(b.name))
    .slice(0, limit);
}

/** The text with the trailing @prefix finished as `@name `. */
export const completeAt = (text: string, name: string): string => text.replace(AT, (_, lead: string) => `${lead}@${name} `);
