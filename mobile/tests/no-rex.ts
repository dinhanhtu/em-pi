// Tests that open a real tmux window must not open one in the developer's live rex server instead: take rex off PATH.
import { existsSync } from "node:fs";
import { join } from "node:path";
import { resetRexStatus } from "../rex.ts";

/** Hides rex from PATH; the returned function puts PATH back. */
export function hideRex(): () => void {
  const saved = process.env.PATH;
  process.env.PATH = (saved ?? "").split(":").filter((dir) => !existsSync(join(dir, "rex"))).join(":");
  resetRexStatus();
  return () => {
    process.env.PATH = saved;
    resetRexStatus();
  };
}
