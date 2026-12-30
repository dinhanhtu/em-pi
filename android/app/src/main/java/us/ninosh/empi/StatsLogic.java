package us.ninosh.empi;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.function.DoubleFunction;

/** The sums, shares and comparisons the Stats screen words (web statsCompare.ts, and the stats helpers in logic.ts). */
final class StatsLogic {
    static final String[] RANGES = {"today", "7d", "30d", "all"};
    static final String[] RANGE_LABELS = {"Today", "7 days", "30 days", "All"};
    static final String[] SOURCES = {"omp", "agy", "claude", "alibaba"};
    private static final String[] AGAINST = {"yesterday so far", "the 7 days before", "the 30 days before", null};

    private StatsLogic() {}

    /** "+12% vs yesterday so far"; null with no earlier stretch or none of that metric in it (a percent of zero says nothing). */
    static String versusBefore(String range, double current, Double before) {
        int at = Arrays.asList(RANGES).indexOf(range);
        String against = at < 0 ? null : AGAINST[at];
        if (against == null || before == null || !(before > 0)) return null;
        double ratio = current / before;
        // a percent past a few hundred stops being readable; "98x" is
        if (ratio >= 3) return Math.round(ratio) + "\u00d7 " + against;
        long change = Math.round((ratio - 1) * 100);
        return (change == 0 ? "same as" : (change > 0 ? "+" : "\u2212") + Math.abs(change) + "% vs") + " " + against;
    }

    /** "Cost +25% vs the 7 days before" for every agent shown together; tokens when none of them records a price. */
    static String totalsVersus(List<StatsTotals.Agent> agents, String range) {
        double cost = 0, costBefore = 0, tokens = 0, tokensBefore = 0;
        boolean any = false;
        for (StatsTotals.Agent a : agents) {
            if (!a.available || !a.hasBefore) continue;
            any = true;
            tokens += a.tokens;
            tokensBefore += a.beforeTokens == null ? 0 : a.beforeTokens;
            if (a.cost == null) continue;
            cost += a.cost;
            costBefore += a.beforeCost == null ? 0 : a.beforeCost;
        }
        if (!any) return null;
        String c = versusBefore(range, cost, costBefore);
        if (c != null) return "Cost " + c;
        String t = versusBefore(range, tokens, tokensBefore);
        return t == null ? null : "Tokens " + t;
    }

    /** A row's slice of the whole ("38%"); a sliver reads "<1%" rather than 0%, which would say the row cost nothing. */
    static String shareLabel(double value, double whole) {
        if (!(whole > 0) || !(value > 0)) return null;
        double pct = value / whole * 100;
        return pct < 1 ? "<1%" : Math.min(100, Math.round(pct)) + "%";
    }

    /** What the listed rows leave out: the server lists a range's top eight only, so the shares stop short of 100%. */
    static String restLabel(List<Double> values, double whole, DoubleFunction<String> show) {
        double rest = whole;
        for (double v : values) rest -= v;
        String share = shareLabel(rest, whole);
        // summing floats leaves dust when the rows are everything there is; that is not a row of its own
        if (share == null || rest < whole * 0.0005) return null;
        return show.apply(rest) + " " + share + " in everything else";
    }

    /** Requests, the token total (when the headline is cost) and the output tokens. */
    static String rankSub(StatsReport.Row r, boolean showTotal) {
        String out = PaneHeadFormat.compact(r.requests) + " requests";
        if (showTotal) out += " \u00b7 " + PaneHeadFormat.compact(r.tokens()) + " tokens";
        return out + " \u00b7 " + PaneHeadFormat.compact(r.output) + " output";
    }

    static String folderLabel(String folder) {
        String s = folder.replaceFirst("^-?(?:[^-]+-)?Develop-", "").replaceFirst("^-+", "");
        return s.isEmpty() ? folder : s;
    }

    /** Requests, cost and tokens of every agent that ran; `costMissing` when one that ran has no price (agy is quota-based). */
    static double[] sum(List<StatsTotals.Agent> agents) {
        double requests = 0, cost = 0, tokens = 0, missing = 0;
        for (StatsTotals.Agent a : agents) {
            if (!a.available) continue;
            requests += a.requests;
            cost += a.cost == null ? 0 : a.cost;
            tokens += a.tokens;
            if (a.cost == null && a.requests > 0) missing = 1;
        }
        return new double[] {requests, cost, tokens, missing};
    }

    static String totalsNote(boolean costMissing) {
        return "Tokens include cached ones." + (costMissing ? " * leaves out agents with no cost figure (agy is quota-based)." : "");
    }

    static String foot(String source, String ago) {
        switch (source) {
            case "agy": return "Decoded from agy conversation logs, newest request " + ago + ". Token counts are approximate.";
            case "alibaba": return "The part of omp's data served by the Alibaba Token Plan, newest request " + ago + ". A flat monthly plan has no per-token price, so figures are tokens; the plan's credits are in the quota strip.";
            case "claude": return "From Claude Code session logs, newest request " + ago + ". Cost is each session's recorded total spread over its requests; output tokens are under-reported by the logs. Only sessions still on disk count.";
            default: return "Data from omp stats, newest request " + ago + ". Costs are estimates, not bills.";
        }
    }

    static String barDetail(String label, String shown, double requests) {
        long n = Math.round(requests);
        return label + ": " + shown + ", " + n + (n == 1 ? " request" : " requests");
    }

    /** The bar under a finger at x across a plot width wide starting at left, clamped to the ends; -1 when there is none. */
    static int barAt(float x, float left, float width, int count) {
        if (count <= 0 || !(width > 0)) return -1;
        return Math.min(count - 1, Math.max(0, (int) Math.floor((x - left) / width * count)));
    }

    /** "peak $12.30 on Dec 20": a tie names the latest bar, the one nearest now. */
    static String peakLabel(List<StatsReport.Point> series, boolean cost, DoubleFunction<String> show) {
        double top = -1;
        String name = "";
        for (StatsReport.Point p : series) {
            if (p.value(cost) >= top) {
                top = p.value(cost);
                name = p.label;
            }
        }
        return top > 0 ? "peak " + show.apply(top) + " on " + name : "peak " + show.apply(Math.max(top, 0));
    }

    static String agoLabel(long ms, long now) {
        String t = PaneOrder.timeAgo(ms, now);
        return t.equals("now") ? "just now" : t + " ago";
    }

    /** One entry per provider with a window: its tightest window's short text, the blocked ones first. */
    static List<String[]> quotaWorst(JSONArray providers) {
        return quotaWorst(providers, false);
    }

    /** Same as {@link #quotaWorst(JSONArray)}, optionally appending paceIndex + ETA when projected to run out before reset. */
    static List<String[]> quotaWorst(JSONArray providers, boolean includePace) {
        List<String[]> rows = new ArrayList<>();
        for (int i = 0; providers != null && i < providers.length(); i++) {
            JSONObject p = providers.optJSONObject(i);
            JSONArray ws = p == null ? null : p.optJSONArray("windows");
            if (ws == null || ws.length() == 0) continue;
            JSONObject w = ws.optJSONObject(0);
            for (int j = 1; j < ws.length(); j++) if (ws.optJSONObject(j).optDouble("remaining", 0) < w.optDouble("remaining", 0)) w = ws.optJSONObject(j);
            double rem = w.optDouble("remaining", 0);
            String pct = rem < 10 ? String.format(java.util.Locale.ROOT, "%.1f", rem) : String.valueOf(Math.round(rem));
            String name = ws.length() > 1 ? (w.isNull("label") ? w.optString("key") : w.optString("label")) + " " : "";
            int tone = PaneHeadFormat.quotaTone(rem);
            String extra = "";
            if (includePace) {
                JSONObject pace = w.optJSONObject("pace");
                if (pace != null && !pace.isNull("paceIndex") && !pace.isNull("etaHours")) {
                    double idx = pace.optDouble("paceIndex", 0);
                    double eta = pace.optDouble("etaHours", 0);
                    if (idx > 1.0 && eta > 0) {
                        extra = " " + String.format(java.util.Locale.ROOT, "%.1fx", idx) + " ~" + etaLabel(eta);
                        tone = Math.max(tone, idx > 1.5 ? PaneHeadFormat.BAD : PaneHeadFormat.WARN);
                    }
                }
            }
            rows.add(new String[] {p.optString("label"), name + pct + "%" + (p.has("staleAt") ? " stale" : "") + extra, String.valueOf(tone)});
        }
        // stable: a healthy provider keeps the server's order behind the blocked ones
        rows.sort((a, b) -> Integer.compare(Integer.parseInt(b[2]), Integer.parseInt(a[2])));
        return rows;
    }

    static String etaLabel(double hours) {
        if (hours < 1) return Math.max(1, Math.round(hours * 60)) + "m";
        if (hours < 48) return Math.round(hours) + "h";
        return Math.round(hours / 24) + "d";
    }

    /** "3.2%/h · 1.6x · ETA ~18h · resets in 2d" for the expanded Stats quota meter. */
    static String paceDetail(JSONObject w, long resets, long now) {
        List<String> parts = new ArrayList<>();
        JSONObject pace = w == null ? null : w.optJSONObject("pace");
        if (pace != null) {
            double rate = pace.optDouble("pctPerHour", 0);
            if (rate > 0) parts.add(String.format(java.util.Locale.ROOT, "%.1f%%/h", rate));
            if (!pace.isNull("paceIndex") && pace.optDouble("paceIndex", 0) > 0) {
                parts.add(String.format(java.util.Locale.ROOT, "%.1fx", pace.optDouble("paceIndex")));
            }
            if (!pace.isNull("etaHours") && pace.optDouble("etaHours", 0) > 0) {
                parts.add("ETA ~" + etaLabel(pace.optDouble("etaHours")));
            }
        }
        if (resets > 0) parts.add("resets in " + PaneHeadFormat.resetLabel(resets, now));
        return String.join(" \u00b7 ", parts);
    }

    /** Top pane contributors ("alpha 75% · beta 25%"), or null when none. */
    static String paceShares(JSONObject w) {
        JSONObject pace = w == null ? null : w.optJSONObject("pace");
        JSONArray shares = pace == null ? null : pace.optJSONArray("paneShares");
        if (shares == null || shares.length() == 0) return null;
        StringBuilder s = new StringBuilder();
        for (int i = 0; i < Math.min(3, shares.length()); i++) {
            JSONObject sh = shares.optJSONObject(i);
            if (sh == null) continue;
            if (s.length() > 0) s.append(" \u00b7 ");
            s.append(sh.optString("label")).append(' ').append(sh.optInt("pct")).append('%');
        }
        return s.length() > 0 ? s.toString() : null;
    }
}
