package us.ninosh.empi;

import android.app.Activity;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * The questions routines ask (the gates of mobile/web/src/views/Inbox.tsx). PC notices, routines and autopilot stay in
 * the web dashboard, which the footer button opens.
 */
final class InboxScreen extends PollingScreen implements GateCard.Callbacks {
    private static final long PERIOD_MS = 5000;
    private static final String RECENT = "#recent";

    private final Runnable openDashboardInbox;
    private final Runnable badgeChanged;
    private final Map<String, GateCard> cards = new HashMap<>();
    private List<GateInfo> gates = new ArrayList<>();
    private boolean loaded;
    private LinearLayout list;
    private TextView count;
    private TextView recentLabel;
    private TextView empty;
    private List<String> order;

    InboxScreen(Activity host, Palette p, Runnable openDashboardInbox, Runnable badgeChanged) {
        super(host, p, PERIOD_MS);
        this.openDashboardInbox = openDashboardInbox;
        this.badgeChanged = badgeChanged;
        build();
    }

    @Override
    int badge() {
        int open = 0;
        for (GateInfo g : gates) if (g.open()) open++;
        return open;
    }

    @Override
    protected void header() {
        LinearLayout bar = UiKit.row(host);
        count = UiKit.text(host, "", 14, p.muted, true);
        bar.addView(count, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));
        bar.addView(UiKit.button(host, p, "Refresh", UiKit.PLAIN, v -> refresh()));
        column.addView(bar, UiKit.wide(host, 4));

        // a build only happens for a new look: the old cards carry the old colours, so they are made again by the next render
        if (list != null) list.removeAllViews();
        cards.clear();
        order = null;
        list = UiKit.column(host);
        recentLabel = UiKit.text(host, "Recent", 13, p.muted, true);
        empty = UiKit.text(host, "", 15, p.muted, false);
        empty.setPadding(0, UiKit.dp(host, 24), 0, UiKit.dp(host, 12));
        column.addView(list, UiKit.wide(host, 10));

        Button more = UiKit.button(host, p, "More in the dashboard", UiKit.PLAIN, v -> openDashboardInbox.run());
        column.addView(more, UiKit.wide(host, 16));
    }

    @Override
    protected void fetch() {
        Bg.run(host, () -> GateInfo.parse(NativeApi.get(host, "/api/gates")), (read, e) -> {
            if (read != null) {
                gates = read;
                loaded = true;
                render();
                badgeChanged.run();
            }
            finished(e);
        });
    }

    @Override
    protected void render() {
        long now = System.currentTimeMillis();
        int open = badge();
        count.setText(!loaded ? "Loading\u2026" : open > 0 ? open + " waiting for your answer" : "Nothing is waiting");
        count.setTextColor(open > 0 ? p.warn : p.muted);

        List<GateInfo> sorted = new ArrayList<>();
        for (GateInfo g : gates) if (g.open()) sorted.add(g);
        for (GateInfo g : gates) if (!g.open()) sorted.add(g);
        List<String> ids = new ArrayList<>();
        cards.keySet().retainAll(idsOf(gates));
        for (GateInfo g : sorted) {
            if (!g.open() && !ids.contains(RECENT)) ids.add(RECENT);
            ids.add(g.id);
            GateCard c = cards.get(g.id);
            if (c == null) {
                c = new GateCard(host, p, this);
                cards.put(g.id, c);
            }
            c.update(g, now);
        }
        if (ids.equals(order)) return;
        order = ids;
        list.removeAllViews();
        if (ids.isEmpty()) {
            empty.setText(loaded ? "No routine is asking anything." : "");
            empty.setVisibility(loaded ? View.VISIBLE : View.GONE);
            list.addView(empty);
            return;
        }
        for (String id : ids) {
            if (id.equals(RECENT)) list.addView(recentLabel, UiKit.wide(host, 6));
            else list.addView(cards.get(id).card, UiKit.wide(host, 10));
        }
    }

    private static List<String> idsOf(List<GateInfo> gates) {
        List<String> ids = new ArrayList<>();
        for (GateInfo g : gates) ids.add(g.id);
        return ids;
    }

    @Override
    public void changed() {
        refresh();
    }
}
