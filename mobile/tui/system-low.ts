// The phone's "This computer" strip (ui/SystemStrip.tsx) in the text client: GET /api/system, already read for the panes backend,
// also reports the host's battery, CPU, RAM and free disk. An agent running in a rex `rx:` block can fill the disk or drain the battery
// while the person watches only its pane, so the header names what is low, in the phone's own wording and thresholds (systemParts).

import { systemParts } from "../web/src/logic.ts";
import type { SystemInfo } from "../web/src/types.ts";

const NONE = { battery: null, cpu: null, memory: null, disk: null };

/** "This computer low: battery 12% · disk 3.1 GB free", or "" while every figure is fine or the answer is missing. */
export function systemNotice(system: Partial<SystemInfo> | null | undefined): string {
  if (!system) return "";
  const low = systemParts({ ...NONE, ...system }).filter((p) => p.tone !== "ok");
  return low.length ? `This computer low: ${low.map((p) => p.text).join(" · ")}` : "";
}
