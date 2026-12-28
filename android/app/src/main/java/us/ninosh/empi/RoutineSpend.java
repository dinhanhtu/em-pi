package us.ninosh.empi;

import android.app.Activity;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.HashMap;
import java.util.Map;

/** "Spent today $41.94 \u00b7 7 days $78.65" on a routine's card (web RoutineCost): read from /api/stats/routines, at most once a minute. */
final class RoutineSpend {
    private static final long EVERY_MS = 60_000;

    private Map<String, double[]> today = new HashMap<>();
    private Map<String, double[]> week = new HashMap<>();
    private String raw = "";
    private long at;
    private boolean loading;

    /** {cost, tokens} per routine. */
    static Map<String, double[]> parse(String json) throws JSONException {
        Map<String, double[]> out = new HashMap<>();
        JSONArray rows = new JSONObject(json).optJSONArray("routines");
        for (int i = 0; rows != null && i < rows.length(); i++) {
            JSONObject r = rows.optJSONObject(i);
            if (r != null) out.put(r.optString("routine"), new double[] {r.optDouble("cost", 0), r.optDouble("tokens", 0)});
        }
        return out;
    }

    /** Priced steps show money; agy and Claude Code steps carry no price, so a routine of those shows tokens. */
    static String line(Map<String, double[]> today, Map<String, double[]> week, String name) {
        if (!week.containsKey(name)) return null;
        return "Spent today " + show(today.get(name)) + " \u00b7 7 days " + show(week.get(name));
    }

    private static String show(double[] s) {
        return s == null ? "$0.00" : s[0] > 0 ? PaneHeadFormat.money(s[0]) : PaneHeadFormat.compact(s[1]) + " tokens";
    }

    String line(String name) {
        return line(today, week, name);
    }

    void refresh(Activity host, Runnable changed) {
        long now = System.currentTimeMillis();
        if (loading || now - at < EVERY_MS) return;
        loading = true;
        Bg.run(host, () -> new String[] {NativeApi.get(host, "/api/stats/routines?range=today"), NativeApi.get(host, "/api/stats/routines?range=7d")}, (both, e) -> {
            loading = false;
            at = System.currentTimeMillis();
            // an unchanged answer draws nothing, so a poll never closes a picker the person has open
            if (both == null || (both[0] + both[1]).equals(raw)) return;
            raw = both[0] + both[1];
            try {
                today = parse(both[0]);
                week = parse(both[1]);
            } catch (JSONException ignored) {
                return;
            }
            changed.run();
        });
    }
}
