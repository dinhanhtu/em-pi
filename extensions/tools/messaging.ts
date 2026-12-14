import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { registerWaTools } from "./messaging/wa.ts";
import { registerTeamsTools } from "./messaging/teams.ts";
import { registerJiraTools } from "./messaging/jira.ts";
import { registerConfluenceTools } from "./messaging/confluence.ts";
import { registerGhTools } from "./messaging/github.ts";

export function registerMessagingTools(pi: ExtensionAPI) {
  registerWaTools(pi);
  registerTeamsTools(pi);
  registerJiraTools(pi);
  registerConfluenceTools(pi);
  registerGhTools(pi);
}
