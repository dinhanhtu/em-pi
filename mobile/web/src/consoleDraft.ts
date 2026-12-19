// A command sent from a reply's code block waits here until the Console page opens and takes it into its input line.

let pending: string | null = null;

export const stashConsoleDraft = (command: string): void => {
  pending = command;
};

/** The stashed command, once: the page that takes it also clears it. */
export function takeConsoleDraft(): string | null {
  const c = pending;
  pending = null;
  return c;
}
