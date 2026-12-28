package us.ninosh.empi;

import android.app.Activity;
import android.view.View;
import android.widget.CheckBox;
import android.widget.LinearLayout;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** The two reports that open under the Stats screen: what compacting a conversation freed (web CompactionCard) and how the app is used (UsageCard). */
final class StatsFolds {
    private StatsFolds() {}

    private static void rank(Activity host, Palette p, LinearLayout box, String name, String right, String sub) {
        LinearLayout head = UiKit.row(host);
        head.addView(UiKit.text(host, name, 14, p.text, true), new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));
        head.addView(UiKit.text(host, right, 14, p.text, true));
        box.addView(head, UiKit.wide(host, 10));
        box.addView(UiKit.text(host, sub, 12, p.muted, false));
    }

    private static String gap(double min) {
        return min >= 120 ? Math.round(min / 60) + " h" : Math.round(min) + " min";
    }

    /** `json` is GET /api/compactions?days=30. */
    static View compaction(Activity host, Palette p, String json, long now) throws JSONException {
        JSONObject s = new JSONObject(json).getJSONObject("summary");
        LinearLayout box = UiKit.column(host);
        int total = s.optInt("total", 0);
        if (total == 0) {
            box.addView(UiKit.text(host, "No compactions in the last " + s.optInt("days", 30) + " days.", 13, p.muted, false));
            return box;
        }
        box.addView(UiKit.text(host, "Freed per compaction, last " + s.optInt("days", 30) + " days", 16, p.text, true));
        JSONArray kinds = s.optJSONArray("kinds");
        for (int i = 0; kinds != null && i < kinds.length(); i++) {
            JSONObject k = kinds.getJSONObject(i);
            int n = k.optInt("count", 0);
            StringBuilder sub = new StringBuilder(n + " compaction" + (n == 1 ? "" : "s") + ", " + PaneHeadFormat.compact(k.optDouble("freed", 0)) + " tokens freed");
            if (!k.isNull("medianGapMin")) sub.append(" \u00b7 the next one came ").append(gap(k.optDouble("medianGapMin"))).append(" later (median)");
            if (k.optInt("noGain", 0) > 0) sub.append(" \u00b7 ").append(k.optInt("noGain")).append(" freed nothing");
            rank(host, p, box, k.optString("agent") + " \u00b7 " + k.optString("kind"), k.optInt("freedPct", 0) + "%", sub.toString());
        }
        box.addView(UiKit.text(host, "Latest", 16, p.text, true), UiKit.wide(host, 14));
        JSONArray recent = s.optJSONArray("recent");
        for (int i = 0; recent != null && i < recent.length(); i++) {
            JSONObject r = recent.getJSONObject(i);
            String after = r.isNull("gapMin") ? "" : " \u00b7 " + gap(r.optDouble("gapMin")) + " after the one before";
            rank(host, p, box, r.optString("project"), PaneHeadFormat.compact(r.optDouble("before", 0)) + " \u2192 " + PaneHeadFormat.compact(r.optDouble("after", 0)),
                r.optString("agent") + " \u00b7 " + r.optString("kind") + " \u00b7 " + StatsLogic.agoLabel(r.optLong("ts", 0), now) + after);
        }
        box.addView(UiKit.text(host, "omp and Claude Code write each compaction into the session. agy shows only its fill, so a drop of 10+ points that does not reach 0 is counted as one (inferred).", 12, p.muted, false), UiKit.wide(host, 10));
        return box;
    }

    private static String mins(double s) {
        return s >= 90 ? Math.round(s / 60) + " min" : Math.round(s) + " s";
    }

    private static void rows(Activity host, Palette p, LinearLayout box, String title, JSONArray rows, String unit, long now) throws JSONException {
        if (rows == null || rows.length() == 0) return;
        box.addView(UiKit.text(host, title, 16, p.text, true), UiKit.wide(host, 14));
        for (int i = 0; i < rows.length(); i++) {
            JSONObject r = rows.getJSONObject(i);
            StringBuilder sub = new StringBuilder();
            if (r.has("seconds")) sub.append((mins(r.optDouble("seconds", 0)) + " " + unit).trim());
            if (r.optInt("quick", 0) > 0) sub.append(sub.length() > 0 ? " \u00b7 " : "").append(r.optInt("quick")).append(" left within 3 s");
            if (r.optInt("bounced", 0) > 0) sub.append(sub.length() > 0 ? " \u00b7 " : "").append(r.optInt("bounced")).append(" went straight back");
            sub.append(sub.length() > 0 ? " \u00b7 " : "").append("last ").append(StatsLogic.agoLabel(r.optLong("last", 0), now));
            rank(host, p, box, r.optString("label"), r.optInt("count", 0) + "\u00d7", sub.toString());
        }
    }

    /** `json` is GET /api/usage?days=7; the checkbox is this device's own switch for recording. */
    static View usage(Activity host, Palette p, String json, long now) throws JSONException {
        JSONObject o = new JSONObject(json);
        LinearLayout box = UiKit.column(host);
        CheckBox on = new CheckBox(host);
        on.setText("Record which screens and buttons I use, on this device only, to improve the app. No typed text or agent output is kept.");
        on.setTextColor(p.text);
        on.setChecked(Usage.on());
        on.setOnCheckedChangeListener((b, checked) -> Usage.setOn(host, checked));
        box.addView(on);
        if (!o.optBoolean("enabled", true)) box.addView(UiKit.text(host, "The server has recording off (EM_PI_USAGE=0).", 12, p.muted, false));
        JSONObject s = o.optJSONObject("summary");
        if (s == null) return box;
        if (s.optInt("events", 0) > 0) {
            String since = s.isNull("since") ? "now" : StatsLogic.agoLabel(s.optLong("since"), now);
            box.addView(UiKit.text(host, "Last " + s.optInt("days", 7) + " days: " + s.optInt("events") + " events, the oldest " + since + ".", 12, p.muted, false));
        }
        rows(host, p, box, "Screens opened", s.optJSONArray("views"), "open", now);
        rows(host, p, box, "Buttons tapped", s.optJSONArray("taps"), "", now);
        rows(host, p, box, "Taps that seemed to do nothing", s.optJSONArray("rage"), "", now);
        rows(host, p, box, "Errors", s.optJSONArray("errors"), "", now);
        rows(host, p, box, "Requests that failed", s.optJSONArray("apifail"), "", now);
        return box;
    }
}
