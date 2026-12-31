package us.ninosh.empi;

import android.app.Activity;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.util.List;

/** Today's requests, cost and tokens on one line above the task list; a tap opens the per-agent table under it, and Stats is one more tap away (web UsageToday in AgentTotals.tsx). */
final class UsageToday {
    /** The totals move slowly, and the Tasks screen polls every 5 s. */
    private static final long EVERY_MS = 60_000;

    private final Activity host;
    private final Palette p;
    private final Runnable open;
    private final LinearLayout box;
    private final LinearLayout strip;
    private final LinearLayout table;
    private final TextView summary;
    private final TextView more;
    private StatsTotals.Summary got;
    private boolean expanded;
    private long last;
    private boolean loading;

    UsageToday(Activity host, Palette p, Runnable open) {
        this.host = host;
        this.p = p;
        this.open = open;
        box = UiKit.column(host);
        strip = UiKit.row(host);
        strip.setGravity(android.view.Gravity.CENTER_VERTICAL);
        strip.setBackground(UiKit.shape(host, p.surface, p.border, 1, 8));
        int pad = UiKit.dp(host, 10);
        strip.setPadding(pad, UiKit.dp(host, 8), pad, UiKit.dp(host, 8));
        strip.setClickable(true);
        strip.setOnClickListener(v -> toggle());
        strip.addView(UiKit.text(host, "Agents today", 12, p.muted, false));
        summary = UiKit.text(host, "", 13, p.text, false);
        strip.addView(summary, UiKit.lp(0, -2, UiKit.dp(host, 8), 0, UiKit.dp(host, 8), 0));
        ((LinearLayout.LayoutParams) summary.getLayoutParams()).weight = 1;
        more = UiKit.text(host, "", 12, p.accentText, true);
        strip.addView(more);
        box.addView(strip, UiKit.wide(host, 0));
        table = UiKit.column(host);
        box.addView(table, UiKit.wide(host, 6));
        draw();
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
            this.got = got;
            draw();
            box.setVisibility(View.VISIBLE);
        });
    }

    private void toggle() {
        expanded = !expanded;
        draw();
    }

    /** The line, and under it the per-agent table while open. The table is rebuilt on each answer so it never shows stale numbers. */
    private void draw() {
        more.setText(expanded ? "Details \u25be" : "Details \u203a");
        strip.setContentDescription(expanded ? "Agents today. Hide the per-agent table" : "Agents today. Show the per-agent table");
        table.removeAllViews();
        if (got == null) return;
        summary.setText(line(got.agents));
        if (!expanded) return;
        table.addView(StatsParts.totals(host, p, got, "today", null, source -> open.run()), UiKit.wide(host, 6));
        Button stats = UiKit.button(host, p, "Open Stats", UiKit.PLAIN, v -> open.run());
        table.addView(stats, UiKit.wide(host, 0));
    }

    /** "948 requests \u00b7 $31.83 \u00b7 134M tokens"; a star on the cost when an agent that ran has no price. */
    static String line(List<StatsTotals.Agent> agents) {
        double[] all = StatsLogic.sum(agents);
        if (all[0] == 0) return "no requests yet";
        String requests = all[0] == 1 ? "1 request" : PaneHeadFormat.compact(all[0]) + " requests";
        return requests + " \u00b7 " + PaneHeadFormat.money(all[1]) + (all[3] > 0 ? "*" : "") + " \u00b7 " + PaneHeadFormat.compact(all[2]) + " tokens";
    }
}
