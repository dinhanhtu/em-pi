package us.ninosh.empi;

import android.app.Activity;
import android.text.SpannableStringBuilder;
import android.text.Spanned;
import android.text.style.ForegroundColorSpan;
import android.view.View;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.List;

/** The Stats quota strip (web QuotaStrip): one line of the tightest window per provider, opening to every meter and reset time. */
final class StatsQuota {
    private StatsQuota() {}

    /** Null with nothing to show. `fetchedAt` is unix seconds, or 0. */
    static View view(Activity host, Palette p, JSONArray providers, long fetchedAt, boolean open, Runnable toggle) {
        List<String[]> worst = StatsLogic.quotaWorst(providers);
        if (worst.isEmpty()) return null;
        Card card = new Card(host);
        card.style(p, p.teal, 0.14f, false);
        SpannableStringBuilder line = new SpannableStringBuilder("Quota");
        for (String[] w : worst) {
            line.append(" \u00b7 ").append(w[0]).append(' ');
            int from = line.length();
            line.append(w[1]);
            int tone = Integer.parseInt(w[2]);
            if (tone != PaneHeadFormat.OK) line.setSpan(new ForegroundColorSpan(tone == PaneHeadFormat.BAD ? p.bad : p.warn), from, line.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
        }
        line.append(open ? "  \u25b4" : "  \u25be");
        TextView sum = UiKit.text(host, line, 14, p.text, false);
        sum.setPadding(0, UiKit.dp(host, 6), 0, UiKit.dp(host, 6));
        sum.setOnClickListener(v -> toggle.run());
        sum.setContentDescription("AI quota remaining. " + (open ? "Hide the quota bars" : "Show quota bars and reset times"));
        card.body.addView(sum);
        if (open) bars(host, p, card.body, providers, fetchedAt);
        return card;
    }

    /** Every provider's meters with pace and reset time, and a note when the cached read is old: the open part of the quota card. */
    static void bars(Activity host, Palette p, LinearLayout into, JSONArray providers, long fetchedAt) {
        long now = System.currentTimeMillis();
        for (int i = 0; i < providers.length(); i++) {
            JSONObject pr = providers.optJSONObject(i);
            JSONArray ws = pr == null ? null : pr.optJSONArray("windows");
            if (ws == null || ws.length() == 0) continue;
            LinearLayout box = UiKit.column(host);
            String stale = pr.has("staleAt") ? "  stale \u00b7 read " + PaneOrder.timeAgo(pr.optLong("staleAt") * 1000, now) + " ago" : "";
            SpannableStringBuilder head = new SpannableStringBuilder(pr.optString("label") + stale);
            JSONObject panes = pr.optJSONObject("panes");
            int open = panes == null ? 0 : panes.optInt("open");
            if (open > 0) {
                int working = panes.optInt("working");
                int from = head.length();
                head.append("  ").append(String.valueOf(open)).append(open == 1 ? " pane \u00b7 " : " panes \u00b7 ");
                head.append(working == 0 ? "idle" : open == 1 ? "working" : working + " working");
                head.setSpan(new ForegroundColorSpan(working > 0 ? p.ok : p.muted), from, head.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
            }
            box.addView(UiKit.text(host, head, 13, p.text, true));
            for (int j = 0; j < ws.length(); j++) {
                JSONObject w = ws.optJSONObject(j);
                double rem = w.optDouble("remaining", 0);
                long resets = w.isNull("resetsAt") ? 0 : w.optLong("resetsAt", 0);
                String key = w.isNull("label") ? w.optString("key") : w.optString("label");
                if ("Monthly Credits".equalsIgnoreCase(key)) key = "Monthly";
                String figure = (rem < 10 ? String.format(java.util.Locale.ROOT, "%.1f", rem) : String.valueOf(Math.round(rem))) + "%";
                box.addView(PaneHeadMeter.row(host, p, key, rem, PaneHeadFormat.quotaTone(rem), figure, StatsLogic.paceDetail(w, resets, now)));
                String shares = StatsLogic.paceShares(w);
                if (shares != null) {
                    TextView sv = UiKit.text(host, shares, 11, p.muted, false);
                    sv.setPadding(UiKit.dp(host, PaneHeadMeter.BAR_INDENT_DP), 0, 0, UiKit.dp(host, 2));
                    box.addView(sv);
                }
            }
            into.addView(box, UiKit.wide(host, 6));
        }
        if (fetchedAt > 0 && now - fetchedAt * 1000 > 300_000) {
            into.addView(UiKit.text(host, "Quota cache is " + PaneOrder.timeAgo(fetchedAt * 1000, now) + " old", 12, p.muted, false));
        }
    }
}
