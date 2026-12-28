package us.ninosh.empi;

import org.json.JSONArray;
import org.json.JSONObject;

import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.ArrayList;
import java.util.List;

/** The plan and the steps of a routine card, worded as the web's routineLogic.ts (planRows, stepLine, stepGroups, stepsCount, loopLine). */
final class RoutineSteps {
    /** One line of a fold; {@code bad} paints it red (a failed step). */
    static final class Row {
        final String text;
        final boolean bad;

        Row(String text, boolean bad) {
            this.text = text;
            this.bad = bad;
        }
    }

    private RoutineSteps() {}

    /** One line per step of the plan, loop bodies indented: "work \u00b7 run \u00b7 45m: omp -p ...". */
    static List<Row> plan(JSONArray plan) {
        List<Row> out = new ArrayList<>();
        addPlan(plan, 0, out);
        return out;
    }

    private static void addPlan(JSONArray plan, int depth, List<Row> out) {
        for (int i = 0; plan != null && i < plan.length(); i++) {
            JSONObject s = plan.optJSONObject(i);
            if (s == null) continue;
            List<String> facts = new ArrayList<>();
            for (String key : new String[] {"kind", "timeout"}) {
                String v = RoutineCards.str(s, key);
                if (v != null && !v.isEmpty()) facts.add(v);
            }
            int retries = s.optInt("retries", 0);
            if (retries > 0) facts.add(retries + (retries == 1 ? " retry" : " retries"));
            String onError = RoutineCards.str(s, "on_error");
            if (onError != null && !onError.isEmpty()) facts.add("carries on if it fails");
            String what = RoutineCards.str(s, "what");
            out.add(new Row("\u21b3 ".repeat(depth) + s.optString("id") + " \u00b7 " + String.join(" \u00b7 ", facts) + (what != null && !what.isEmpty() ? ": " + what : ""), false));
            addPlan(s.optJSONArray("steps"), depth + 1, out);
        }
    }

    static String planHeading(int rows) {
        return "Plan (" + rows + (rows == 1 ? " step)" : " steps)");
    }

    /** "scan: done \u00b7 3 items", "pick: waiting", "fetch: failed \u00b7 auth: the login was refused". */
    static String stepLine(JSONObject s, ZoneId zone) {
        String id = s.optString("id");
        String status = s.optString("status");
        String error = RoutineCards.str(s, "error");
        boolean limited = error != null && error.startsWith("rate limited:");
        String retryAt = RoutineCards.str(s, "retryAt");
        if (status.equals("retry") && retryAt != null) {
            return id + ": " + (limited ? "rate limited, " : "") + "tries again at " + clock(retryAt, zone) + (error != null && !error.isEmpty() && !limited ? " \u00b7 " + error : "");
        }
        String items = s.has("items") ? " \u00b7 " + s.optInt("items") + (s.optInt("items") == 1 ? " item" : " items") : "";
        return id + ": " + status + items + (error != null && !error.isEmpty() ? " \u00b7 " + error : "");
    }

    private static String clock(String iso, ZoneId zone) {
        try {
            ZonedDateTime t = OffsetDateTime.parse(iso).atZoneSameInstant(zone);
            return String.format("%02d:%02d", t.getHour(), t.getMinute());
        } catch (RuntimeException e) {
            return "";
        }
    }

    /** The steps that did something on their own lines (after the one running now), then the skipped ones named together. */
    static List<Row> steps(JSONArray steps, String running, ZoneId zone) {
        List<Row> out = new ArrayList<>();
        List<String> skipped = new ArrayList<>();
        if (running != null) out.add(new Row(running + ": running now", false));
        for (int i = 0; steps != null && i < steps.length(); i++) {
            JSONObject s = steps.optJSONObject(i);
            if (s == null) continue;
            if (s.optString("status").equals("skipped")) skipped.add(s.optString("id"));
            else out.add(new Row(stepLine(s, zone), s.optString("status").equals("failed")));
        }
        if (!skipped.isEmpty()) out.add(new Row("skipped: " + String.join(", ", skipped), false));
        return out;
    }

    /** "3" or "3, 4 skipped", the count in a Steps heading. */
    static String count(JSONArray steps) {
        int ran = 0;
        int skipped = 0;
        for (int i = 0; steps != null && i < steps.length(); i++) {
            JSONObject s = steps.optJSONObject(i);
            if (s == null) continue;
            if (s.optString("status").equals("skipped")) skipped++;
            else ran++;
        }
        return skipped > 0 ? ran + ", " + skipped + " skipped" : String.valueOf(ran);
    }

    /** "pass 2 of 3 \u00b7 until 19:00", or "loop over: 3 passes done"; null for a routine without a loop. */
    static String loop(JSONObject l, ZoneId zone) {
        if (l == null) return null;
        String over = RoutineCards.str(l, "over");
        if (over != null && !over.isEmpty()) return "loop over: " + over;
        String until = RoutineCards.str(l, "until");
        String when = until == null || until.isEmpty() ? "" : " \u00b7 until " + (clock(until, zone).isEmpty() ? until : clock(until, zone));
        String from = RoutineCards.str(l, "from");
        int tasks = l.optInt("tasks", 0);
        String source = from != null && !from.isEmpty() ? "tasks from " + from + " \u00b7 " : tasks > 0 ? tasks + (tasks == 1 ? " task" : " tasks") + " \u00b7 " : "";
        int max = l.optInt("max", 0);
        return source + "pass " + (l.optInt("pass") + 1) + (max > 0 ? " of " + max : "") + when;
    }
}
