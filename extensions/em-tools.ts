import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { registerSearchTools } from "./tools/search.ts";
import { registerStructuredTools } from "./tools/structured.ts";
import { registerNetworkTools } from "./tools/network.ts";
import { registerTmuxTools } from "./tools/tmux.ts";
import { registerSddTaskTools } from "./tools/sdd-tasks.ts";
import { registerSddProjectTools } from "./tools/sdd-project.ts";
import { registerGraphifyTools } from "./tools/graphify.ts";
import { registerGitnexusTools } from "./tools/gitnexus.ts";
import { registerCodegraphTools } from "./tools/codegraph.ts";
import { registerGitTools } from "./tools/git.ts";
import { registerMessagingTools } from "./tools/messaging.ts";

export default function (pi: ExtensionAPI) {
  registerSearchTools(pi);
  registerStructuredTools(pi);
  registerNetworkTools(pi);
  registerTmuxTools(pi);
  registerSddTaskTools(pi);
  registerSddProjectTools(pi);
  registerGraphifyTools(pi);
  registerGitnexusTools(pi);
  registerCodegraphTools(pi);
  registerGitTools(pi);
  registerMessagingTools(pi);
}
