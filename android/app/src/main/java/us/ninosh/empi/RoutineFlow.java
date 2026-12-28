package us.ninosh.empi;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

/** A routine's plan as a chain of nodes coloured by a run, and the run's steps as bars along its time (web routineFlow.ts). */
final class RoutineFlow {
    static final class Node {
        String key;
        String id;
        String kind;
        /** "30m \u00b7 2 retries \u00b7 3 items \u00b7 took 4m". */
        String facts;
        String what;
        int depth;
        String error;
        /** What the run recorded for it: one id, or one per pass of a loop body step. */
        List<String> ids = new ArrayList<>();
        Long began;
        Long ended;
        /** "plan" with no run, "" for a loop body step the run did not list on its own. */
        String state;

        /** A step has something it may have printed once the run began it. */
        boolean hasOutput() {
            return Arrays.asList("running", "done", "failed", "waiting", "retry").contains(state);
        }

        String mark() {
            switch (state) {
                case "plan": case "todo": return "\u25cb";
                case "running": return "\u25cf";
                case "done": return "\u2713";
                case "failed": return "\u2717";
                case "waiting": return "\u2026";
                case "retry": return "\u21bb";
                case "skipped": return "\u2013";
                default: return "\u00b7";
            }
        }

        /** "review run \u00b7 done", "scan gate \u00b7 not reached". */
        String kindLine() {
            return kind + (state.isEmpty() || state.equals("plan") ? "" : " \u00b7 " + (state.equals("todo") ? "not reached" : state));
        }
    }

    static final class Bar {
        Node node;
        /** Percent of the run's span where the bar starts and how wide it is. */
        double left;
        double width;
        String label;

        String line() {
            StringBuilder s = new StringBuilder(node.id);
            if (!node.state.isEmpty()) s.append(" \u00b7 ").append(node.state);
            if (!label.isEmpty()) s.append(" \u00b7 ").append(label);
            return s.toString();
        }
    }

    private static final List<String> WORST = Arrays.asList("failed", "running", "waiting", "retry", "done", "skipped");

    private RoutineFlow() {}

    private static String stateOf(String status) {
        switch (status) {
            case "done": case "ok": return "done";
            case "failed": case "skipped": case "retry": case "waiting": case "running": return status;
            case "pending": return "running";
            default: return "";
        }
    }

    private static List<JSONObject> recorded(JSONObject run, String id, String parent) {
        List<JSONObject> out = new ArrayList<>();
        JSONArray steps = run.optJSONArray("steps");
        for (int i = 0; steps != null && i < steps.length(); i++) {
            JSONObject x = steps.optJSONObject(i);
            if (x == null) continue;
            String xid = x.optString("id");
            if (parent == null) {
                if (xid.equals(id)) out.add(x);
            } else if (xid.startsWith(parent + "#") && xid.endsWith("/" + id) && xid.substring(parent.length() + 1, xid.length() - id.length() - 1).matches("\\d+")) {
                out.add(x);
            }
        }
        return out;
    }

    /** `run` may be null (the plain plan); `running` is the step the engine is on now, or null. */
    static List<Node> nodes(JSONArray plan, JSONObject run, String running) {
        List<Node> out = new ArrayList<>();
        add(out, plan, run, running, 0, null);
        return out;
    }

    private static void add(List<Node> out, JSONArray plan, JSONObject run, String running, int depth, String parent) {
        for (int i = 0; plan != null && i < plan.length(); i++) {
            JSONObject s = plan.optJSONObject(i);
            if (s == null) continue;
            String id = s.optString("id");
            List<JSONObject> entries = run == null ? new ArrayList<>() : recorded(run, id, parent);
            List<String> states = new ArrayList<>();
            for (JSONObject e : entries) states.add(stateOf(e.optString("status")));
            String worst = "";
            for (String w : WORST) if (states.contains(w)) { worst = w; break; }
            boolean live = running != null && (running.equals(id) || (parent != null && running.equals(parent + "/" + id)));
            Node n = new Node();
            n.state = run == null ? "plan" : live ? "running" : !entries.isEmpty() ? worst : depth == 0 ? "todo" : "";
            n.key = depth + ":" + i + ":" + id;
            n.id = id;
            n.kind = s.optString("kind");
            n.what = RoutineCards.str(s, "what") == null ? "" : s.optString("what");
            n.depth = depth;
            long took = 0;
            Long began = null;
            boolean timed = !entries.isEmpty();
            long end = Long.MIN_VALUE;
            JSONObject failed = null;
            for (JSONObject e : entries) {
                n.ids.add(e.optString("id"));
                took += e.optLong("took", 0);
                if (e.has("began")) {
                    long b = e.optLong("began");
                    began = began == null ? b : Math.min(began, b);
                }
                if (e.has("began") && e.has("took")) end = Math.max(end, e.optLong("began") + e.optLong("took"));
                else timed = false;
                if (failed == null && "failed".equals(stateOf(e.optString("status"))) && !e.optString("error").isEmpty()) failed = e;
            }
            n.began = began;
            n.ended = timed ? end : null;
            if ("failed".equals(n.state) && failed != null) n.error = failed.optString("error");
            List<String> facts = new ArrayList<>();
            String timeout = RoutineCards.str(s, "timeout");
            if (timeout != null && !timeout.isEmpty()) facts.add(timeout);
            int retries = s.optInt("retries", 0);
            if (retries > 0) facts.add(retries + (retries == 1 ? " retry" : " retries"));
            if (RoutineCards.str(s, "on_error") != null && !s.optString("on_error").isEmpty()) facts.add("carries on");
            if (entries.size() == 1 && entries.get(0).has("items")) {
                int items = entries.get(0).optInt("items");
                facts.add(items + (items == 1 ? " item" : " items"));
            }
            if (parent != null && entries.size() > 1) facts.add(entries.size() + " passes");
            if (took >= 5_000) facts.add("took " + RoutineWords.span(took));
            n.facts = String.join(" \u00b7 ", facts);
            out.add(n);
            add(out, s.optJSONArray("steps"), run, running, depth + 1, id);
        }
    }

    /** The steps that began, as bars along the run's own time. One still running reaches to `now`, or to where the run ended. */
    static List<Bar> bars(List<Node> nodes, long start, Long finished, long now) {
        List<Bar> out = new ArrayList<>();
        long end = finished != null ? finished : now;
        for (Node n : nodes) if (n.ended != null) end = Math.max(end, n.ended);
        long span = Math.max(1_000, end - start);
        for (Node n : nodes) {
            if (n.began == null) continue;
            long stop = n.ended != null ? n.ended : end;
            Bar b = new Bar();
            b.node = n;
            b.left = Math.min(99, Math.max(0, (n.began - start) * 100.0 / span));
            b.width = Math.min(100 - b.left, Math.max(1.5, (stop - n.began) * 100.0 / span));
            b.label = n.ended == null ? "" : RoutineWords.span(n.ended - n.began);
            out.add(b);
        }
        return out;
    }
}
