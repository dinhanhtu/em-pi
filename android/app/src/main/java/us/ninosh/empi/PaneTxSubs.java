package us.ninosh.empi;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

/** The sub-agents a session spawned as rows to list (web logic.ts recentSubAgents, countRows, usageLine). */
final class PaneTxSubs {
    /** Only the last few days show until asked: older runs are rarely what the reader came for. */
    static final int RECENT_DAYS = 3;
    private static final long DAY_MS = 24L * 60 * 60 * 1000;

    /** One line of the list; `depth` is how many sub-agents deep it sits. */
    static final class Row {
        final int depth;
        final String id;
        final String agentName;
        final String title;
        final String usage;
        final long updated;
        final long tokens;

        private Row(int depth, JSONObject r) {
            this.depth = depth;
            id = r.optString("id");
            agentName = r.optString("agentName");
            title = r.optString("title");
            usage = usageLine(r);
            updated = r.optLong("updated");
            tokens = r.optLong("tokens");
        }
    }

    private static final class Node {
        final JSONObject row;
        final List<Node> kids;

        Node(JSONObject row, List<Node> kids) {
            this.row = row;
            this.kids = kids;
        }
    }

    private PaneTxSubs() {}

    /** Newest first at every level; unless `all`, only those updated in the last {@link #RECENT_DAYS}, keeping an older one that has a recent one below it. */
    static List<Row> rows(JSONArray sessions, boolean all, long now) {
        List<Row> out = new ArrayList<>();
        flatten(walk(sessions, all, now - RECENT_DAYS * DAY_MS), 0, out);
        return out;
    }

    private static List<Node> walk(JSONArray list, boolean all, long cutoff) {
        List<Node> nodes = new ArrayList<>();
        for (int i = 0; list != null && i < list.length(); i++) {
            JSONObject r = list.optJSONObject(i);
            if (r == null) continue;
            List<Node> kids = walk(r.optJSONArray("children"), all, cutoff);
            if (all || r.optLong("updated") >= cutoff || !kids.isEmpty()) nodes.add(new Node(r, kids));
        }
        nodes.sort(Comparator.comparingLong((Node n) -> n.row.optLong("updated")).reversed());
        return nodes;
    }

    private static void flatten(List<Node> nodes, int depth, List<Row> out) {
        for (Node n : nodes) {
            out.add(new Row(depth, n.row));
            flatten(n.kids, depth + 1, out);
        }
    }

    /** The small print under a sub-agent: model, input and output tokens, cost; whatever is known. */
    static String usageLine(JSONObject r) {
        List<String> parts = new ArrayList<>();
        String model = r.isNull("model") ? "" : r.optString("model");
        if (!model.isEmpty()) parts.add(PaneHeadFormat.shortModel(model));
        double in = r.optDouble("input", 0);
        double out = r.optDouble("output", 0);
        if (in != 0 || out != 0) parts.add("in " + PaneHeadFormat.compact(in) + " \u00b7 out " + PaneHeadFormat.compact(out));
        double cost = r.isNull("cost") ? 0 : r.optDouble("cost", 0);
        if (cost != 0) parts.add((r.optBoolean("costEst") ? "~" : "") + PaneHeadFormat.money(cost) + (r.optBoolean("costPartial") ? "+" : ""));
        return String.join(" \u00b7 ", parts);
    }

    /** The small print under a row's title: its usage, how long ago it ran and its tokens. */
    static String small(Row r, long now) {
        String when = PaneOrder.timeAgo(r.updated, now);
        return (r.usage.isEmpty() ? "" : r.usage + " \u00b7 ") + (when.equals("now") ? "just now" : when + " ago") + (r.tokens > 0 ? " \u00b7 " + PaneHeadFormat.compact(r.tokens) : "");
    }

    /** "own 4.1M + sub-agents 54.8M" for a session that spawned sub-agents, else "". */
    static String splitLabel(JSONObject totals) {
        double subs = totals.optDouble("subagents", 0);
        return subs == 0 ? "" : "own " + PaneHeadFormat.compact(totals.optDouble("own", 0)) + " + sub-agents " + PaneHeadFormat.compact(subs);
    }
}
