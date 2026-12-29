package us.ninosh.empi;

import android.app.Activity;
import android.net.Uri;
import android.widget.LinearLayout;

import org.json.JSONArray;

import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Consumer;

/**
 * The sub-agents a listed session spawned, folded under its card (web SubAgents). The list is asked for without them (they are most of
 * its body), so a fold reads one session's page when first opened and keeps the answer until the screen is left.
 */
final class SessionsSubs {
    private final Activity host;
    private final Palette p;
    private final Runnable redraw;
    private final Consumer<String> open;
    private final Map<String, JSONArray> kids = new HashMap<>();
    private final Map<String, String> failed = new HashMap<>();
    private final Set<String> loading = new HashSet<>();
    private final Set<String> unfolded = new HashSet<>();
    private final Set<String> older = new HashSet<>();

    SessionsSubs(Activity host, Palette p, Runnable redraw, Consumer<String> open) {
        this.host = host;
        this.p = p;
        this.redraw = redraw;
        this.open = open;
    }

    /** The fold's button, and under it the rows once it is open. */
    void add(LinearLayout card, String id, long now) {
        boolean shown = unfolded.contains(id);
        boolean busy = loading.contains(id);
        String label = busy ? "Loading\u2026" : shown && kids.containsKey(id) ? "Hide sub-agents" : "Sub-agents";
        card.addView(UiKit.button(host, p, label, UiKit.PLAIN, v -> toggle(id)), UiKit.wide(host, 6));
        if (!shown) return;
        String bad = failed.get(id);
        if (bad != null) card.addView(PaneTxFoot.note(host, bad, p.bad));
        JSONArray all = kids.get(id);
        if (all == null) return;
        boolean full = older.contains(id);
        List<PaneTxSubs.Row> rows = PaneTxSubs.rows(all, full, now);
        int hidden = PaneTxSubs.rows(all, true, now).size() - rows.size();
        String none = SessionsLogic.noSubsNote(rows.size(), hidden);
        if (!none.isEmpty()) card.addView(PaneTxFoot.note(host, none, p.muted));
        for (PaneTxSubs.Row r : rows) card.addView(line(r, now));
        if (hidden > 0) card.addView(UiKit.button(host, p, "Show " + hidden + " older", UiKit.PLAIN, v -> {
            older.add(id);
            redraw.run();
        }), UiKit.wide(host, 6));
    }

    private LinearLayout line(PaneTxSubs.Row r, long now) {
        LinearLayout line = UiKit.column(host);
        line.setPadding(UiKit.dp(host, 14 * r.depth), UiKit.dp(host, 6), 0, 0);
        line.addView(UiKit.text(host, (r.agentName.isEmpty() ? "sub-agent" : r.agentName) + " \u00b7 " + r.title, 14, p.text, false));
        line.addView(UiKit.text(host, PaneTxSubs.small(r, now), 12, p.muted, false));
        line.setMinimumHeight(UiKit.dp(host, 44));
        if (DashboardLink.validView("session/" + r.id)) {
            UsageTouch.named(line, "Open a sub-agent");
            line.setContentDescription("Open sub-agent " + r.title);
            line.setOnClickListener(v -> open.accept(r.id));
        }
        return line;
    }

    private void toggle(String id) {
        if (loading.contains(id)) return;
        if (unfolded.remove(id)) {
            redraw.run();
            return;
        }
        unfolded.add(id);
        if (!kids.containsKey(id)) load(id);
        redraw.run();
    }

    private void load(String id) {
        loading.add(id);
        failed.remove(id);
        Bg.run(host, () -> SessionsLogic.subAgents(NativeApi.get(host, "/api/sessions/" + Uri.encode(id) + "?limit=1")), (list, e) -> {
            loading.remove(id);
            if (list != null) kids.put(id, list);
            else failed.put(id, e == null || e.getMessage() == null ? "Could not read the sub-agents." : e.getMessage());
            redraw.run();
        });
    }
}
