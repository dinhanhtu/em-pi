package us.ninosh.empi;

import android.app.Activity;
import android.view.View;
import android.widget.LinearLayout;

import org.json.JSONException;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.function.Consumer;

/** What the agents cost and how much they did, per agent, model and project, with the quota left (web Stats.tsx). */
final class StatsScreen extends PollingScreen {
    private static final long PERIOD_MS = 30_000;
    private static final String RANGE_KEY = "stats-range";
    private static final String SOURCE_KEY = "stats-source";
    /** Shared with the web's quota strip on this page. */
    private static final String QUOTA_KEY = "em-pi.quota.open.stats";

    private StatsRead read;
    private String range;
    private String source;
    private boolean rangeOpen;
    private boolean compactOpen;
    private boolean usageOpen;
    private boolean quotaOpen;
    private String picked;
    private String drawn = "";
    private LinearLayout top;
    private LinearLayout rest;
    private SystemStripView system;
    private final Consumer<String> openRoutine;
    private final Consumer<String> openPane;

    StatsScreen(Activity host, Palette p, Consumer<String> openRoutine, Consumer<String> openPane) {
        super(host, p, PERIOD_MS);
        this.openRoutine = openRoutine;
        this.openPane = openPane;
        String r = PaneListPrefs.text(host, RANGE_KEY, "7d");
        range = Arrays.asList(StatsLogic.RANGES).contains(r) ? r : "7d";
        String s = PaneListPrefs.text(host, SOURCE_KEY, "omp");
        source = Arrays.asList(StatsLogic.SOURCES).contains(s) ? s : "omp";
        quotaOpen = PaneListPrefs.flag(host, QUOTA_KEY, true);
        build();
    }

    @Override
    int badge() {
        return 0;
    }

    @Override
    protected void header() {
        top = UiKit.column(host);
        column.addView(top, UiKit.wide(host, 0));
        system = new SystemStripView(host, p, backend -> { });
        column.addView(system.view, UiKit.wide(host, 8));
        rest = UiKit.column(host);
        column.addView(rest, UiKit.wide(host, 8));
        drawn = "";
    }

    private boolean current() {
        return read != null && read.range.equals(range) && read.source.equals(source)
            && (!compactOpen || read.compaction != null) && (!usageOpen || read.usage != null);
    }

    @Override
    protected void fetch() {
        system.poll(System.currentTimeMillis());
        String r = range;
        String s = source;
        boolean c = compactOpen;
        boolean u = usageOpen;
        Bg.run(host, () -> StatsRead.load(host, r, s, c, u), (got, e) -> {
            if (got != null) {
                read = got;
                render();
            }
            finished(e);
            // a choice made while this read ran: read again now, not at the next tick
            if (e == null && !current()) refresh();
        });
    }

    private void choose(String newRange, String newSource) {
        if (newRange != null) {
            range = newRange;
            PaneListPrefs.setText(host, RANGE_KEY, newRange);
        }
        if (newSource != null) {
            source = newSource;
            PaneListPrefs.setText(host, SOURCE_KEY, newSource);
        }
        picked = null;
        refresh();
        render();
    }

    private View rangeChips() {
        LinearLayout r = UiKit.row(host);
        int gap = UiKit.dp(host, 8);
        if (!rangeOpen) {
            // shut it is one chip naming the range; a tap lists them, and picking one shuts it
            r.addView(PaneListChips.chip(host, p, StatsLogic.RANGE_LABELS[Arrays.asList(StatsLogic.RANGES).indexOf(range)] + " \u25be", false, v -> {
                rangeOpen = true;
                render();
            }));
            return r;
        }
        for (int i = 0; i < StatsLogic.RANGES.length; i++) {
            String id = StatsLogic.RANGES[i];
            r.addView(PaneListChips.chip(host, p, StatsLogic.RANGE_LABELS[i], id.equals(range), v -> {
                rangeOpen = false;
                choose(id, null);
            }), UiKit.lp(-2, -2, 0, 0, gap, 0));
        }
        return r;
    }

    private View foldChip(String label, boolean open, Runnable toggle) {
        return PaneListChips.chip(host, p, label + (open ? " \u25b4" : " \u25be"), false, v -> {
            toggle.run();
            refresh();
            render();
        });
    }

    @Override
    protected void render() {
        long now = System.currentTimeMillis();
        String key = (read == null ? "" : read.raw) + "|" + range + "|" + source + "|" + rangeOpen + "|" + compactOpen + "|" + usageOpen + "|" + quotaOpen + "|" + current() + "|" + now / 60_000;
        if (key.equals(drawn)) return;
        drawn = key;
        top.removeAllViews();
        rest.removeAllViews();
        top.addView(rangeChips());
        if (read != null) {
            top.addView(StatsParts.totals(host, p, read.summary, range, source, s -> choose(null, s)), UiKit.wide(host, 8));
            View spend = StatsParts.spend(host, p, read.spends, openRoutine);
            if (spend != null) top.addView(spend, UiKit.wide(host, 8));
            View quota = StatsQuota.view(host, p, read.quota, read.quotaAt, quotaOpen, () -> {
                quotaOpen = !quotaOpen;
                PaneListPrefs.setFlag(host, QUOTA_KEY, quotaOpen);
                render();
            });
            if (quota != null) top.addView(quota, UiKit.wide(host, 8));
        }
        if (read == null || !read.range.equals(range) || !read.source.equals(source)) {
            rest.addView(PaneTxFoot.note(host, "Reading " + source + " stats\u2026", p.muted));
        } else {
            body(now);
        }
        rest.addView(foldChip("Compaction", compactOpen, () -> compactOpen = !compactOpen), UiKit.wide(host, 14));
        folded(read == null ? null : read.compaction, compactOpen, true, now);
        rest.addView(foldChip("App usage", usageOpen, () -> usageOpen = !usageOpen), UiKit.wide(host, 10));
        folded(read == null ? null : read.usage, usageOpen, false, now);
    }

    private void folded(String json, boolean open, boolean compaction, long now) {
        if (!open) return;
        if (json == null) {
            rest.addView(PaneTxFoot.note(host, "Reading\u2026", p.muted));
            return;
        }
        try {
            rest.addView(compaction ? StatsFolds.compaction(host, p, json, now) : StatsFolds.usage(host, p, json, now), UiKit.wide(host, 8));
        } catch (JSONException bad) {
            rest.addView(PaneTxFoot.note(host, "The server's answer was not understood.", p.muted));
        }
    }

    private void body(long now) {
        StatsReport r = read.report;
        StatsReport.Row o = r.overall;
        boolean byCost = source.equals("omp") || source.equals("claude");
        java.util.function.DoubleFunction<String> show = byCost ? PaneHeadFormat::money : PaneHeadFormat::compact;
        double whole = o.value(byCost);
        List<View> tiles = new ArrayList<>();
        tiles.add(StatsParts.tile(host, p, "Requests", PaneHeadFormat.compact(o.requests), r.errors > 0 ? PaneHeadFormat.compact(r.errors) + " errors" : "no errors"));
        if (byCost) {
            String versus = StatsLogic.versusBefore(range, o.cost, r.previousCost);
            tiles.add(StatsParts.tile(host, p, source.equals("omp") ? "Est. cost" : "Cost", PaneHeadFormat.money(o.cost), versus != null ? versus : source.equals("claude") ? "from Claude Code" : "API-equivalent"));
            tiles.add(StatsParts.tile(host, p, "Tokens", PaneHeadFormat.compact(o.tokens()), PaneHeadFormat.compact(o.output) + " output"));
        } else {
            String versus = StatsLogic.versusBefore(range, o.tokens(), r.previousTokens);
            tiles.add(StatsParts.tile(host, p, "Tokens", PaneHeadFormat.compact(o.tokens()), versus != null ? versus : "incl. cached"));
            tiles.add(StatsParts.tile(host, p, "Output", PaneHeadFormat.compact(o.output), "response + thinking"));
        }
        tiles.add(StatsParts.tile(host, p, "Cache hit", String.format(java.util.Locale.ROOT, "%.1f%%", r.cacheRate * 100), r.tokensPerSecond > 0 ? Math.round(r.tokensPerSecond) + " tok/s" : null));
        rest.addView(StatsParts.tiles(host, tiles));
        if (r.series.size() > 1) rest.addView(new StatsBarsView(host, p, r.series, byCost, show, picked, label -> picked = label), UiKit.wide(host, 14));
        rest.addView(StatsParts.ranking(host, p, "By model", r.byModel, false, byCost, whole, show, null), UiKit.wide(host, 14));
        rest.addView(StatsParts.ranking(host, p, "By project", r.byFolder, source.equals("omp") || source.equals("alibaba"), byCost, whole, show,
            name -> GatePanes.under(host, p, read.panes, name, openPane, now)), UiKit.wide(host, 14));
        if (r.asOf > 0) rest.addView(UiKit.text(host, StatsLogic.foot(source, StatsLogic.agoLabel(r.asOf, now)), 12, p.muted, false), UiKit.wide(host, 12));
    }
}
