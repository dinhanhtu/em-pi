package us.ninosh.empi;

import android.app.Activity;
import android.view.View;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.util.List;

/** Today's requests, cost and tokens on one line above the task list; a tap opens Stats (web UsageToday in AgentTotals.tsx). */
final class UsageToday {
    /** The totals move slowly, and the Tasks screen polls every 5 s. */
    private static final long EVERY_MS = 60_000;

    private final Activity host;
    private final LinearLayout box;
    private final TextView summary;
    private long last;
    private boolean loading;

    UsageToday(Activity host, Palette p, Runnable open) {
        this.host = host;
        box = UiKit.row(host);
        box.setGravity(android.view.Gravity.CENTER_VERTICAL);
        box.setBackground(UiKit.shape(host, p.surface, p.border, 1, 8));
        int pad = UiKit.dp(host, 10);
        box.setPadding(pad, UiKit.dp(host, 8), pad, UiKit.dp(host, 8));
        box.setClickable(true);
        box.setContentDescription("Agents today. Open Stats");
        box.setOnClickListener(v -> open.run());
        box.addView(UiKit.text(host, "Agents today", 12, p.muted, false));
        summary = UiKit.text(host, "", 13, p.text, false);
        box.addView(summary, UiKit.lp(0, -2, UiKit.dp(host, 8), 0, UiKit.dp(host, 8), 0));
        ((LinearLayout.LayoutParams) summary.getLayoutParams()).weight = 1;
        box.addView(UiKit.text(host, "Stats \u203a", 12, p.accentText, true));
        // nothing until the first answer, as on the web
        box.setVisibility(View.GONE);
    }

    View view() {
        return box;
    }

    /** Reads the totals unless they are fresh. */
    void refresh() {
        long now = System.currentTimeMillis();
        if (loading || now - last < EVERY_MS) return;
        loading = true;
        Bg.run(host, () -> new StatsTotals.Summary(NativeApi.get(host, "/api/stats/summary?range=today")), (got, e) -> {
            loading = false;
            if (got == null || !"today".equals(got.range)) return;
            last = now;
            summary.setText(line(got.agents));
            box.setVisibility(View.VISIBLE);
        });
    }

    /** "948 requests \u00b7 $31.83 \u00b7 134M tokens"; a star on the cost when an agent that ran has no price. */
    static String line(List<StatsTotals.Agent> agents) {
        double[] all = StatsLogic.sum(agents);
        if (all[0] == 0) return "no requests yet";
        String requests = all[0] == 1 ? "1 request" : PaneHeadFormat.compact(all[0]) + " requests";
        return requests + " \u00b7 " + PaneHeadFormat.money(all[1]) + (all[3] > 0 ? "*" : "") + " \u00b7 " + PaneHeadFormat.compact(all[2]) + " tokens";
    }
}
