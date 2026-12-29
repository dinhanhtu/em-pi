package us.ninosh.empi;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** The numbers behind a card's activity strip (web/src/activityLogic.ts): runs as bars along the last half hour, their summary, the sub-agent tree. */
final class PaneHeadBars {
    static final long WINDOW_MS = 30 * 60_000L;
    private static final double MIN_PCT = 1.2; // a run of seconds still has to be seen
    static final int SHOWN = 8;

    private PaneHeadBars() {}

    static final class Bar {
        final String status;
        final double left;
        final double width;

        Bar(String status, double left, double width) {
            this.status = status;
            this.left = left;
            this.width = width;
        }
    }

    static final class Sub {
        final String name;
        final boolean working;
        final int depth;

        Sub(String name, boolean working, int depth) {
            this.name = name;
            this.working = working;
            this.depth = depth;
        }
    }

    /** Each run as a bar along the window that ends `now`, in percent of its width. */
    static List<Bar> bars(JSONArray segments, long now) {
        List<Bar> out = new ArrayList<>();
        long start = now - WINDOW_MS;
        for (int i = 0; segments != null && i < segments.length(); i++) {
            JSONObject g = segments.optJSONObject(i);
            if (g == null) continue;
            long from = Math.max(g.optLong("from"), start);
            long to = Math.min(g.optLong("to"), now);
            if (to < from) continue;
            double width = Math.max((to - from) / (double) WINDOW_MS * 100, MIN_PCT);
            double left = Math.min((from - start) / (double) WINDOW_MS * 100, 100 - width);
            out.add(new Bar(g.optString("s"), left, width));
        }
        return out;
    }

    /** "working 12 min, idle 8 min": the time in each status, longest first; empty when nothing was seen. */
    static String summary(JSONArray segments, long now) {
        long start = now - WINDOW_MS;
        Map<String, Long> total = new LinkedHashMap<>();
        for (int i = 0; segments != null && i < segments.length(); i++) {
            JSONObject g = segments.optJSONObject(i);
            if (g == null) continue;
            long ms = Math.max(0, Math.min(g.optLong("to"), now) - Math.max(g.optLong("from"), start));
            total.merge(g.optString("s"), ms, Long::sum);
        }
        List<Map.Entry<String, Long>> rows = new ArrayList<>();
        for (Map.Entry<String, Long> e : total.entrySet()) if (e.getValue() >= 30_000) rows.add(e);
        rows.sort(Comparator.comparing((Map.Entry<String, Long> e) -> e.getValue()).reversed()); // stable: ties keep first-seen order
        StringBuilder sb = new StringBuilder();
        for (Map.Entry<String, Long> e : rows) {
            if (sb.length() > 0) sb.append(", ");
            sb.append(word(e.getKey())).append(' ').append(Math.round(e.getValue() / 60_000.0)).append(" min");
        }
        return sb.toString();
    }

    private static String word(String status) {
        return "attention".equals(status) ? "waiting for you" : status;
    }

    /** The status one part of {@link #summary} ("working 12 min") is about, or null when it names none. */
    static String statusOf(String part) {
        if (part.startsWith("waiting for you")) return "attention";
        for (String s : new String[] {"working", "idle"}) if (part.startsWith(s + " ")) return s;
        return null;
    }

    /** A flat idle strip says nothing; show it once something happened or runs now. */
    static boolean worthShowing(JSONArray segments, boolean running) {
        if (running) return true;
        for (int i = 0; segments != null && i < segments.length(); i++) {
            JSONObject g = segments.optJSONObject(i);
            if (g != null && !"idle".equals(g.optString("s"))) return true;
        }
        return false;
    }

    /** Every sub-agent, each right below the one that spawned it; `parent` is a path prefix, so it never loops. */
    static List<Sub> subRows(JSONArray subs) {
        List<Sub> out = new ArrayList<>();
        below(subs, null, 0, out);
        return out;
    }

    private static void below(JSONArray subs, String parent, int depth, List<Sub> out) {
        for (int i = 0; subs != null && i < subs.length(); i++) {
            JSONObject s = subs.optJSONObject(i);
            if (s == null) continue;
            String of = s.isNull("parent") ? null : s.optString("parent");
            if (parent == null ? of != null : !parent.equals(of)) continue;
            out.add(new Sub(s.optString("name"), s.optBoolean("working"), depth));
            below(subs, s.optString("id"), depth + 1, out);
        }
    }
}
