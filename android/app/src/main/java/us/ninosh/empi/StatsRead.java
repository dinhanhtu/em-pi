package us.ninosh.empi;

import android.app.Activity;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.List;

/** Everything one refresh of the Stats screen reads, kept with the range and source it was read for. */
final class StatsRead {
    String range;
    String source;
    StatsReport report;
    StatsTotals.Summary summary;
    List<StatsTotals.Spend> spends;
    JSONArray quota;
    /** The panes, for the agents shown under a project; empty when the list could not be read. */
    List<PaneInfo> panes;
    /** Unix seconds the server last read the quotas, or 0. */
    long quotaAt;
    /** The two reports that open under the screen, read only while open. */
    String compaction;
    String usage;
    /** Every answer as received, to tell a changed read from the same one. */
    String raw;

    static StatsRead load(Activity host, String range, String source, boolean compaction, boolean usage) throws Exception {
        StatsRead x = new StatsRead();
        x.range = range;
        x.source = source;
        String stats = NativeApi.get(host, "/api/stats?range=" + range + "&source=" + source);
        String summary = NativeApi.get(host, "/api/stats/summary?range=" + range);
        String spends = NativeApi.get(host, "/api/stats/routines?range=" + range);
        String quota = NativeApi.get(host, "/api/quota");
        x.report = new StatsReport(stats);
        x.summary = new StatsTotals.Summary(summary);
        x.spends = StatsTotals.spends(spends);
        JSONObject q = new JSONObject(quota);
        x.quota = q.optJSONArray("providers");
        x.panes = panes(host);
        x.quotaAt = q.optLong("fetchedAt", 0);
        x.compaction = compaction ? NativeApi.get(host, "/api/compactions?days=30") : null;
        x.usage = usage ? NativeApi.get(host, "/api/usage?days=7") : null;
        x.raw = stats + summary + spends + quota + x.compaction + x.usage + GatePanes.digest(x.panes);
        return x;
    }

    /** The agents under a project are a garnish: a pane list that fails must not hide the numbers. */
    private static List<PaneInfo> panes(Activity host) {
        try {
            return PaneInfo.parse(NativeApi.get(host, "/api/panes"));
        } catch (Exception e) {
            return new java.util.ArrayList<>();
        }
    }
}
