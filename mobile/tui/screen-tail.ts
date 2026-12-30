import { trimBlankTail } from "../web/src/screenTail.ts";

// The phone drops the empty rows under a shell's prompt (PaneView.tsx) because a capture is as tall as the pane and the prompt would
// sit above the fold. A rex `rx:` block left at its shell is the usual pane with such a tail; an agent's screen keeps its rows.

/** The rows of an open pane's screen: the capture as it came for an agent, without its empty tail for a pane that runs none. */
export const screenRows = (text: string, agent: string | null): string[] => (agent ? text : trimBlankTail(text)).split("\n");
