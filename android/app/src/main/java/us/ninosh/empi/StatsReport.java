package us.ninosh.empi;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

/** What GET /api/stats?range=&source= answers: the totals, the spend over time, and the top models and folders. */
final class StatsReport {
    static final class Row {
        final String name;
        final double requests;
        final double input;
        final double output;
        final double cacheRead;
        final double cacheWrite;
        final double cost;

        Row(JSONObject o) {
            name = o.optString("name");
            requests = o.optDouble("requests", 0);
            input = o.optDouble("input", 0);
            output = o.optDouble("output", 0);
            cacheRead = o.optDouble("cacheRead", 0);
            cacheWrite = o.optDouble("cacheWrite", 0);
            cost = o.optDouble("cost", 0);
        }

        double tokens() {
            return input + output + cacheRead + cacheWrite;
        }

        double value(boolean byCost) {
            return byCost ? cost : tokens();
        }
    }

    static final class Point {
        final String label;
        final double requests;
        final double cost;
        final double tokens;

        Point(JSONObject o) {
            label = o.optString("label");
            requests = o.optDouble("requests", 0);
            cost = o.optDouble("cost", 0);
            tokens = o.optDouble("tokens", 0);
        }

        double value(boolean byCost) {
            return byCost ? cost : tokens;
        }
    }

    final String source;
    final String range;
    /** Milliseconds of the newest request, 0 when unknown. */
    final long asOf;
    final Row overall;
    final double cacheRate;
    final double tokensPerSecond;
    final double errors;
    final List<Row> byModel = new ArrayList<>();
    final List<Row> byFolder = new ArrayList<>();
    final List<Point> series = new ArrayList<>();
    /** Cost and tokens of the stretch one range earlier; null for "all". */
    final Double previousCost;
    final Double previousTokens;

    StatsReport(String json) throws JSONException {
        JSONObject o = new JSONObject(json);
        source = o.optString("source");
        range = o.optString("range");
        asOf = o.isNull("asOf") ? 0 : o.optLong("asOf", 0);
        JSONObject all = o.getJSONObject("overall");
        overall = new Row(all);
        cacheRate = all.optDouble("cacheRate", 0);
        tokensPerSecond = all.isNull("tokensPerSecond") ? 0 : all.optDouble("tokensPerSecond", 0);
        errors = all.optDouble("errors", 0);
        fill(byModel, o.optJSONArray("byModel"));
        fill(byFolder, o.optJSONArray("byFolder"));
        JSONArray s = o.optJSONArray("series");
        for (int i = 0; s != null && i < s.length(); i++) series.add(new Point(s.getJSONObject(i)));
        JSONObject prev = o.isNull("previous") ? null : o.optJSONObject("previous");
        previousCost = prev == null ? null : prev.optDouble("cost", 0);
        previousTokens = prev == null ? null : prev.optDouble("tokens", 0);
    }

    private static void fill(List<Row> into, JSONArray a) throws JSONException {
        for (int i = 0; a != null && i < a.length(); i++) into.add(new Row(a.getJSONObject(i)));
    }
}
