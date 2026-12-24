// One labelled example: what the person said, what the workspace looked like, and the decision that is right.

import type { Decision, Scene } from "../steward/decision.ts";

export interface Case {
  id: string;
  message: string;
  scene: Scene;
  expect: Decision;
  /** For forward and start: the line that should reach the agent, which code composes from the person's words. */
  text?: string;
  /** How the label was made: "seed" by hand, "tell" by mobile/tell.ts, "template" by construction. */
  source: "seed" | "tell" | "template";
}
