/**
 * em-tell — "tell raspberry to run the tests" typed into omp goes to the pane named raspberry, not to this agent.
 * The dashboard (mobile/tell-routes.ts) works out the pane and the message from the words; this only intercepts the
 * prompt. With "send without asking" on (Steward settings) it is forwarded at once, else the person picks Forward, Run
 * here or Cancel. Anything that does not clearly name another agent pane runs here as typed, and so does everything
 * when the dashboard is not running.
 */
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { looksLikeTell } from "../mobile/tell-verb.ts";
import { askTell } from "./tell-client.ts";

const FORWARD = "Forward";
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
    if (found.kind === "match" && found.sent) {
      ctx.ui.notify(`Sent to ${found.name}: ${found.text}`, "info");
      return { action: "handled" };
    }
    const why = found.kind === "error" ? `${found.error}\n` : "";
    const name = found.kind === "match" ? found.name : "the other pane";
    const options = found.kind === "match" ? [FORWARD, HERE, CANCEL] : [HERE, CANCEL];
    const pick = await ctx.ui.select(`${why}Send to ${name}${found.kind === "match" ? `: "${found.text}"` : ""}, or run it here?`, options);
    if (pick === HERE) return { action: "continue" };
    if (pick !== FORWARD || found.kind !== "match") return { action: "handled" };
    const sent = await askTell(event.text, from, true);
    ctx.ui.notify(sent?.kind === "match" && sent.sent ? `Sent to ${sent.name}: ${sent.text}` : `Not sent${sent?.kind === "error" ? `: ${sent.error}` : ""}.`, sent?.kind === "match" && sent.sent ? "info" : "error");
    return { action: "handled" };
  });
}
