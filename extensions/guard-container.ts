// An `rm -rf` inside `podman run` / `docker run` removes files of a throwaway container, not of this machine, so testing a clean-up
// there needs no question. That only holds while the container cannot reach the host: a bind mount, a device, a privileged or
// host-namespace container, or a remote engine puts the host's files (or another machine's) in its reach, and those keep asking.

import { words } from "./guard-rm.ts";

/** dcg rules about removing files; for these, and only these, an isolated container run is let through. */
export const REMOVAL_RULE = /^core\.filesystem:(?:rm-|find-delete)/;

/** Options that give the container a way to the host (or another engine), wherever they appear: a false hit only costs a question. */
const REACHES_HOST = /^(?:-v.*|-[A-Za-z]*v|--volumes?(?:-from)?|--mount|--device|--privileged|--cap-add|--security-opt|--pid|--userns|--ipc|--uts|--rootfs|--remote|--connection|--url|--host)(?:=.*)?$/;

/** True for one plain `podman run …` or `docker run …` (no pipes, `;`, `&&`, `$` or backticks outside single quotes) with nothing in it that reaches the host. */
export function isIsolatedContainerRun(command: string): boolean {
  const w = words(command);
  if (!w || w.length < 4 || (w[0]!.text !== "podman" && w[0]!.text !== "docker") || w[1]!.text !== "run") return false;
  return !w.slice(2).some((t) => REACHES_HOST.test(t.text));
}

// omp loads every file in this directory as an extension and refuses one without a factory; this module is only a library for em-safety.ts.
export default function guardContainer(): void {}
