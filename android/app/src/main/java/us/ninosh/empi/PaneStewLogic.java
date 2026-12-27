package us.ninosh.empi;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.IOException;
import java.util.ArrayList;
import java.util.List;

/** The words and decisions of a pane's steward (web/src/stewardLogic.ts, statusHint.ts, agentAsk.ts and the checks inside PaneAccountActions.tsx). */
final class PaneStewLogic {
    /** What the server says while it will not type into a working agent. */
    static final String BUSY = "try again when it is idle";

    private PaneStewLogic() {}

    /** Model, context fill, compactions and git on one line's worth of parts. `git` is the pane's own git object (branch may be null). */
    static List<PaneHeadFormat.Part> glanceParts(String model, JSONObject context, JSONObject compactions, JSONObject git) {
        List<PaneHeadFormat.Part> parts = new ArrayList<>();
        if (model != null && !model.isEmpty()) parts.add(new PaneHeadFormat.Part(PaneHeadFormat.shortModel(model), PaneHeadFormat.OK));
        PaneHeadFormat.Part ctx = PaneHeadFormat.cardContext(context);
        if (ctx != null) parts.add(ctx);
        PaneHeadFormat.Part compacted = PaneHeadFormat.compactedPart(compactions);
        if (compacted != null) parts.add(compacted);
        if (git != null) parts.add(new PaneHeadFormat.Part(gitText(git), PaneHeadFormat.OK));
        return parts;
    }

    /** The same from one account read (null before the first) and the pane's git object. */
    static List<PaneHeadFormat.Part> glance(JSONObject account, JSONObject git) {
        JSONObject ctx = account == null ? null : account.optJSONObject("context");
        String model = ctx == null || ctx.isNull("model") ? null : ctx.optString("model");
        return glanceParts(model, ctx, account == null ? null : account.optJSONObject("compactions"), git);
    }

    private static String gitText(JSONObject git) {
        String where = git.isNull("branch") ? (git.isNull("head") ? "detached" : git.optString("head")) : git.optString("branch");
        StringBuilder out = new StringBuilder(where);
        if (git.optInt("changed", 0) != 0) out.append(" \u00b1").append(git.optInt("changed"));
        if (git.optInt("ahead", 0) != 0) out.append(" \u2191").append(git.optInt("ahead"));
        return out.toString();
    }

    /** What is said aloud when a run ends and no model report is asked for: null unless the run really ended. `prev` is null before the first look. */
    static String announce(String prev, String next, String name) {
        if (!"working".equals(prev) || "working".equals(next)) return null;
        return "attention".equals(next) ? name + " needs you." : name + " finished.";
    }

    /** A report that needs no model: what is said when asked to speak before any report was written. */
    static String plainReport(String name, String status, List<PaneHeadFormat.Part> parts) {
        String state = "attention".equals(status) ? "needs you" : "working".equals(status) ? "is working" : "is idle";
        StringBuilder out = new StringBuilder(name).append(' ').append(state).append('.');
        for (PaneHeadFormat.Part part : parts) {
            String said = part.text
                    .replaceFirst("^context (\\d+(?:\\.\\d)?)%$", "context $1 percent")
                    .replaceFirst("\u00b1(\\d+)", "$1 changed")
                    .replaceFirst("\u2191(\\d+)", "$1 to push");
            out.append(' ').append(said).append('.');
        }
        return out.toString();
    }

    /** The status chip's line besides its word: how long a run has gone, what to do, or how long it has been quiet. `since` is 0 until the output was seen to change. */
    static String statusHint(String status, long since, long runStart, long now) {
        if ("working".equals(status)) return runStart > 0 ? "running " + PaneHeadFormat.runLength(runStart, now) : "output is changing";
        if ("attention".equals(status)) return "answer below";
        if (since <= 0) return "";
        return since > now - 60_000 ? "just went quiet" : "quiet for " + PaneOrder.timeAgo(since, now);
    }

    /** What is asked before ending a pane's running agent; one wording with the web and the text client. */
    static String agentAsk(String action, String agent) {
        switch (action) {
            case "new": return "Start a new " + agent + " session in this pane? The running one is stopped.";
            case "resume": return "Stop " + agent + " and resume the last session in this directory?";
            case "restart": return "Restart " + agent + "? The running one is stopped and started again with the same command line.";
            default: return "Close " + agent + "? It is stopped.";
        }
    }

    /** A Rex block has no tmux session: its agent can be closed but not started again. */
    static boolean rexPane(String id) {
        return id.startsWith("rx:");
    }

    /** Compacting is offered once the context is half full; where the window is unknown, by the card's own size threshold. */
    static boolean canCompact(JSONObject account) {
        JSONObject ctx = account.optJSONObject("context");
        if (ctx == null) return false;
        String agent = account.optString("agent");
        if (!"omp".equals(agent) && !"claude".equals(agent) && !"agy".equals(agent)) return false;
        Double pct = PaneHeadFormat.contextPercent(ctx);
        return pct != null ? pct >= 50 : PaneHeadFormat.cardContext(ctx).tone != PaneHeadFormat.OK;
    }

    /** " · 5h 97% · 7d 29%" left on an account, for its row in the picker. */
    static String pinLeft(JSONArray windows) {
        StringBuilder out = new StringBuilder();
        for (int i = 0; windows != null && i < windows.length(); i++) {
            JSONObject w = windows.optJSONObject(i);
            if (w == null || "month".equals(w.optString("key"))) continue;
            out.append(" \u00b7 ").append(w.optString("key")).append(' ').append(Math.round(w.optDouble("remaining", 0))).append('%');
        }
        return out.toString();
    }

    /** Whether a refusal is the server waiting for the agent to be idle, which is worth retrying; any other failure is not. */
    static boolean busy(IOException e) {
        return e instanceof NativeApi.Refusal && e.getMessage() != null && e.getMessage().contains(BUSY);
    }
}
