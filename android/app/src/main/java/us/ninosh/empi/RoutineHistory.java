package us.ninosh.empi;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;

/** The past runs of a routine (GET /api/routines/:name/runs), worded as the web's History fold: a line per run, what omp logged for it, its result, its steps. */
final class RoutineHistory {
    static final class Run {
        String key;
        String title;
        String usage = "";
        String result;
        boolean resultBad;
        String failure;
        List<RoutineSteps.Row> rows = new ArrayList<>();
    }

    private RoutineHistory() {}

    static List<Run> parse(String json, long now, ZoneId zone) throws JSONException {
        List<Run> out = new ArrayList<>();
        JSONArray runs = new JSONObject(json).optJSONArray("runs");
        for (int i = 0; runs != null && i < runs.length(); i++) {
            JSONObject r = runs.optJSONObject(i);
            if (r == null) continue;
            Run x = new Run();
            x.key = r.optString("key");
            x.title = (r.optBoolean("manual", false) ? "manual \u00b7 " : "") + RoutineWords.runLine(r, now);
            x.usage = usageLine(r.optJSONObject("usage"));
            x.result = RoutineCards.str(r, "result");
            x.resultBad = x.result != null && RoutineWords.ciBad(x.result);
            x.failure = r.optString("status").equals("failed") ? RoutineWords.failure(r) : null;
            x.rows = RoutineSteps.steps(r.optJSONArray("steps"), null, zone);
            out.add(x);
        }
        return out;
    }

    /** "in 2.1M \u00b7 out 80K \u00b7 cache 45M \u00b7 $1.42": tokens read fresh, written and re-read from the cache, then the cost; empty when omp logged nothing. */
    static String usageLine(JSONObject u) {
        if (u == null) return "";
        List<String> parts = new ArrayList<>();
        parts.add("in " + PaneHeadFormat.compact(u.optDouble("input", 0)));
        parts.add("out " + PaneHeadFormat.compact(u.optDouble("output", 0)));
        if (u.optDouble("cache", 0) > 0) parts.add("cache " + PaneHeadFormat.compact(u.optDouble("cache", 0)));
        if (u.optDouble("cost", 0) > 0) parts.add(PaneHeadFormat.money(u.optDouble("cost", 0)));
        return String.join(" \u00b7 ", parts);
    }
}
