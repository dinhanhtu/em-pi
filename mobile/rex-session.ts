// A rex block id resolves only inside the session rex treats as current: with several sessions open, `rex capture -b <id>`,
// `send-key`, `block call` and `block close` answer "block target not found" for a block of any other session. The dashboard
// read that as a blank screen and swallowed the failed key, so an Enter pressed in the phone or TUI went nowhere, and the
// process lookup that names an agent (omp) failed too. The listing knows each block's session; later calls name it.

const sessionOfBlock = new Map<string, string>();

/** Remember which session a listed block belongs to. */
export const noteSession = (block: string, session: string): void => void sessionOfBlock.set(block, session);

/** `args` aimed at the block's own session when it is known; unchanged before the first listing. */
export function inSession(block: string, args: string[]): string[] {
  const session = sessionOfBlock.get(block);
  return session ? ["--session", session, ...args] : args;
}

/** Test hook. */
export function resetSessions(): void {
  sessionOfBlock.clear();
}
