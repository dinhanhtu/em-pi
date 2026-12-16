/**
 * em-tell — "tell raspberry to run the tests" typed into omp goes to the pane named raspberry, not to this agent.
 * The dashboard (mobile/tell-routes.ts) works out the pane and the message from the words; this only intercepts the
 * prompt. With "send without asking" on (Steward settings) it is forwarded at once, else the person picks Forward, Run
 * here or Cancel. A project with no agent running is started with omp first. Anything that does not clearly name another
 * agent pane or project runs here as typed, and so does everything when the dashboard is not running.
 */
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { looksLikeTell } from "../mobile/tell-verb.ts";
import { askTell, wentTo } from "./tell-client.ts";

const FORWARD = "Forward";
const START = "Start omp there and send";
const HERE = "Run here";
const CANCEL = "Cancel";

export default function (pi: ExtensionAPI) {
  pi.on("input", async (event, ctx) => {
    if (event.source !== "interactive" || !ctx.hasUI || process.env.EM_ROUTINE || !looksLikeTell(event.text)) return { action: "continue" };
    const from = process.env.TMUX_PANE;
    const found = await askTell(event.text, from, false);
    if (!found || found.kind === "none" || found.kind === "self") return { action: "continue" };
    if (found.kind === "ambiguous") {
      ctx.ui.notify(`That could be ${found.names.join(" or ")}: say which.`, "warning");
      return { action: "handled" };
    }
    const done = wentTo(found);
    if (done) {
      ctx.ui.notify(done, "info");
      return { action: "handled" };
    }
    if (found.kind === "start" && found.paneId) {
      ctx.ui.notify(found.reason ?? "Not sent.", "warning"); // omp was started there already: asking again would start a second one
      return { action: "handled" };
    }
    const why = found.kind === "error" ? `${found.error}\n` : "";
    const options = found.kind === "match" ? [FORWARD, HERE, CANCEL] : found.kind === "start" ? [START, HERE, CANCEL] : [HERE, CANCEL];
    const where = found.kind === "match" ? found.name : found.kind === "start" ? `${found.project} (no agent running there)` : "the other pane";
    const pick = await ctx.ui.select(`${why}Send to ${where}${found.kind === "match" || found.kind === "start" ? `: "${found.text}"` : ""}, or run it here?`, options);
    if (pick === HERE) return { action: "continue" };
    if ((pick !== FORWARD && pick !== START) || found.kind === "error") return { action: "handled" };
    const sent = await askTell(event.text, from, true);
    const said = wentTo(sent);
    const failure = sent?.kind === "error" ? sent.error : sent?.kind === "start" ? sent.reason : undefined;
    ctx.ui.notify(said ?? `Not sent${failure ? `: ${failure}` : ""}.`, said ? "info" : "error");
    return { action: "handled" };
  });
}
