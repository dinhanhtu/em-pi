package us.ninosh.empi;

import android.app.Activity;
import android.graphics.drawable.GradientDrawable;
import android.view.Gravity;
import android.view.View;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.util.ArrayList;
import java.util.List;
import java.util.function.Consumer;
import java.util.function.DoubleFunction;
import java.util.function.Function;

/** The tables, tiles and rankings of the Stats screen (web Stats.tsx, AgentTotals, RoutineSpend). */
final class StatsParts {
    private StatsParts() {}

    private static String name(String source) {
        switch (source) {
            case "claude": return "Claude";
            case "alibaba": return "\u21b3 Alibaba";
            default: return source;
        }
    }

    /** One table line: the first cell left, the rest right-aligned; a head line is muted, a pressed one is filled. */
    private static View line(Activity host, Palette p, String[] cells, boolean head, boolean bold, boolean pressed, View.OnClickListener tap) {
        LinearLayout r = UiKit.row(host);
        r.setGravity(Gravity.CENTER_VERTICAL);
        for (int i = 0; i < cells.length; i++) {
            TextView t = UiKit.text(host, cells[i], head ? 12 : 13, head ? p.muted : p.text, bold || (i == 0 && !head));
            t.setGravity(i == 0 ? Gravity.START : Gravity.END);
            t.setSingleLine(i == 0);
            t.setEllipsize(android.text.TextUtils.TruncateAt.END);
            r.addView(t, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, i == 0 ? 1.5f : 1f));
        }
        int pad = UiKit.dp(host, 6);
        r.setPadding(pad, UiKit.dp(host, 8), pad, UiKit.dp(host, 8));
        if (pressed) r.setBackground(UiKit.shape(host, p.wash(p.accent, 0.25f), p.accent, 1, 8));
        if (tap != null) {
            r.setOnClickListener(tap);
            UsageTouch.named(r, "Stats table row");
            r.setMinimumHeight(UiKit.dp(host, 40));
        }
        return r;
    }

    private static Card card(Activity host, Palette p, int hue) {
        Card c = new Card(host);
        c.style(p, hue, 0.14f, false);
        return c;
    }

    private static TextView note(Activity host, Palette p, String text) {
        TextView t = UiKit.text(host, text, 12, p.muted, false);
        t.setPadding(UiKit.dp(host, 6), UiKit.dp(host, 4), 0, 0);
        return t;
    }

    /** Requests, cost and tokens per agent; a tap on a row picks that agent's details below. */
    static View totals(Activity host, Palette p, StatsTotals.Summary s, String range, String selected, Consumer<String> pick) {
        Card c = card(host, p, p.accent);
        c.setContentDescription("Totals per agent");
        c.body.addView(line(host, p, new String[] {"", "Requests", "Cost", "Tokens"}, true, false, false, null));
        for (StatsTotals.Agent a : s.agents) {
            String[] cells = {name(a.source), a.available ? PaneHeadFormat.compact(a.requests) : "\u2013",
                !a.available ? "\u2013" : a.cost == null ? "n/a" : PaneHeadFormat.money(a.cost), a.available ? PaneHeadFormat.compact(a.tokens) : "\u2013"};
            c.body.addView(line(host, p, cells, false, false, a.source.equals(selected), v -> pick.accept(a.source)));
        }
        if (s.alibaba != null) {
            // a slice of omp's row, so it stays out of the "All" sum below
            String[] cells = {name("alibaba"), PaneHeadFormat.compact(s.alibaba.requests), "plan", PaneHeadFormat.compact(s.alibaba.tokens)};
            c.body.addView(line(host, p, cells, false, false, "alibaba".equals(selected), v -> pick.accept("alibaba")));
        }
        double[] all = StatsLogic.sum(s.agents);
        int live = 0;
        for (StatsTotals.Agent a : s.agents) if (a.available) live++;
        if (live > 1) {
            String[] cells = {"All", PaneHeadFormat.compact(all[0]), PaneHeadFormat.money(all[1]) + (all[3] > 0 ? "*" : ""), PaneHeadFormat.compact(all[2])};
            c.body.addView(line(host, p, cells, false, true, false, null));
        }
        String versus = StatsLogic.totalsVersus(s.agents, range);
        if (versus != null) c.body.addView(note(host, p, versus));
        c.body.addView(note(host, p, StatsLogic.totalsNote(all[3] > 0)));
        return c;
    }

    /** What each routine's agents spent in the range, null with nothing to show; a tap on a row hands its routine to `pick` (the web jumps to that routine's sessions). */
    static View spend(Activity host, Palette p, List<StatsTotals.Spend> rows, Consumer<String> pick) {
        if (rows.isEmpty()) return null;
        Card c = card(host, p, p.amber);
        c.setContentDescription("Spend per routine");
        c.body.addView(line(host, p, new String[] {"Routines", "Requests", "Cost", "Tokens"}, true, false, false, null));
        for (StatsTotals.Spend r : rows) {
            c.body.addView(line(host, p, new String[] {r.routine, PaneHeadFormat.compact(r.requests), r.cost > 0 ? PaneHeadFormat.money(r.cost) : "n/a", PaneHeadFormat.compact(r.tokens)}, false, false, false, v -> pick.accept(r.routine)));
        }
        return c;
    }

    static View tile(Activity host, Palette p, String label, String value, String sub) {
        LinearLayout t = UiKit.column(host);
        int hue = p.k > 0 ? tileHue(p, label) : p.text;
        GradientDrawable bg = p.k > 0
            ? new GradientDrawable(GradientDrawable.Orientation.TL_BR, new int[] {p.wash(hue, 0.30f), p.surface})
            : new GradientDrawable();
        if (p.k <= 0) bg.setColor(p.surface);
        bg.setCornerRadius(UiKit.dp(host, 16));
        bg.setStroke(UiKit.dp(host, 1), p.k > 0 ? Palette.mix(hue, p.surface, 0.35f) : p.border);
        t.setBackground(bg);
        int pad = UiKit.dp(host, 12);
        t.setPadding(pad, pad, pad, pad);
        t.addView(UiKit.text(host, label, 12, p.muted, false));
        t.addView(UiKit.text(host, value, 24, hue, true));
        if (sub != null) t.addView(UiKit.text(host, sub, 11, p.muted, false));
        return t;
    }

    /** One hue per kind of figure, so a row of tiles reads at a glance: requests blue, money amber, tokens teal. */
    private static int tileHue(Palette p, String label) {
        if (label.contains("cost") || label.contains("Cost")) return p.amber;
        if (label.equals("Requests")) return p.blue;
        if (label.equals("Cache hit")) return p.ok;
        return p.teal;
    }

    /** Tiles two to a line, equally wide. */
    static View tiles(Activity host, List<View> tiles) {
        LinearLayout grid = UiKit.column(host);
        for (int i = 0; i < tiles.size(); i += 2) {
            LinearLayout r = UiKit.row(host);
            for (int j = i; j < Math.min(i + 2, tiles.size()); j++) {
                LinearLayout.LayoutParams lp = UiKit.lp(0, LinearLayout.LayoutParams.WRAP_CONTENT, j == i ? 0 : UiKit.dp(host, 8), 0, 0, 0);
                lp.weight = 1f;
                r.addView(tiles.get(j), lp);
            }
            grid.addView(r, UiKit.wide(host, i == 0 ? 0 : 8));
        }
        return grid;
    }

    /** A bar filled to `share` percent. */
    static View meter(Activity host, Palette p, double share) {
        int shown = (int) Math.max(2, Math.min(100, Math.round(share)));
        LinearLayout track = UiKit.row(host);
        track.setBackground(UiKit.shape(host, p.wash(p.muted, 0.15f), p.wash(p.muted, 0.15f), 0, 5));
        View fill = new View(host);
        if (p.k > 0) {
            GradientDrawable g = new GradientDrawable(GradientDrawable.Orientation.LEFT_RIGHT, new int[] {p.accent, 0xFF62CDBE});
            g.setCornerRadius(UiKit.dp(host, 5));
            fill.setBackground(g);
        } else {
            fill.setBackground(UiKit.shape(host, p.ok, p.ok, 0, 5));
        }
        track.addView(fill, new LinearLayout.LayoutParams(0, UiKit.dp(host, 10), shown));
        track.addView(new View(host), new LinearLayout.LayoutParams(0, UiKit.dp(host, 10), 100 - shown));
        return track;
    }

    /** By model / By project: a bar per row scaled to the biggest, each row's share of the whole, and what the rows leave out. */
    static View ranking(Activity host, Palette p, String title, List<StatsReport.Row> rows, boolean folders, boolean byCost, double whole, DoubleFunction<String> show, Function<String, View> under) {
        LinearLayout box = UiKit.column(host);
        box.addView(UiKit.text(host, title, 16, p.text, true));
        double max = 0.0001;
        List<Double> values = new ArrayList<>();
        for (StatsReport.Row r : rows) {
            max = Math.max(max, r.value(byCost));
            values.add(r.value(byCost));
        }
        for (StatsReport.Row r : rows) {
            LinearLayout head = UiKit.row(host);
            String label = folders ? StatsLogic.folderLabel(r.name) : r.name;
            TextView n = UiKit.text(host, label, 14, p.text, true);
            n.setSingleLine(true);
            n.setEllipsize(android.text.TextUtils.TruncateAt.MIDDLE);
            head.addView(n, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));
            String share = StatsLogic.shareLabel(r.value(byCost), whole);
            head.addView(UiKit.text(host, show.apply(r.value(byCost)) + (share == null ? "" : " " + share), 14, p.text, true));
            box.addView(head, UiKit.wide(host, 10));
            box.addView(meter(host, p, r.value(byCost) / max * 100), UiKit.wide(host, 4));
            box.addView(UiKit.text(host, StatsLogic.rankSub(r, byCost), 12, p.muted, false));
            View live = under == null ? null : under.apply(label);
            if (live != null) box.addView(live);
        }
        String rest = StatsLogic.restLabel(values, whole, show);
        if (rest != null) box.addView(UiKit.text(host, rest, 12, p.muted, false), UiKit.wide(host, 6));
        return box;
    }
}
