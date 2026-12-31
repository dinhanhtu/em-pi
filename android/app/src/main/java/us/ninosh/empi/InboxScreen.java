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
import java.util.function.Consumer;

/**
 * The questions routines ask (the gates of mobile/web/src/views/Inbox.tsx), then the PC's notices and the routines. The Autopilot card sits above them.
 * The rest of the web Inbox (a routine's plan, steps, history and editing) stays in the dashboard, which the footer button opens.
 */
final class InboxScreen extends PollingScreen implements GateCard.Callbacks {
    private static final long PERIOD_MS = 5000;
    private static final String RECENT = "#recent";
    private static final long SCOPE_MS = 10_000;

    private final Consumer<String> openDashboard;
    private final Runnable badgeChanged;
    private final Map<String, GateCard> cards = new HashMap<>();
    private List<GateInfo> gates = new ArrayList<>();
    private boolean loaded;
    private LinearLayout list;
    private TextView count;
    private TextView recentLabel;
    private TextView empty;
    private List<String> order;
    private InboxProjectBar projects;
    private AckAllBar ackAll;
    private OsNoticesView pcNotices;
    private RoutinesView routines;
    private AutopilotView autopilot;
    private InboxScope scope;
    private long scopeAt;
    private boolean moreOpen;
    private List<PaneInfo> paneList = new ArrayList<>();
    private final Consumer<String> openPane;

    InboxScreen(Activity host, Palette p, Consumer<String> openDashboard, Runnable badgeChanged, Consumer<String> openPane) {
        super(host, p, PERIOD_MS);
        this.openPane = openPane;
        this.openDashboard = openDashboard;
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
        // the dashboard link folds behind one chip, as on the Panes list
        Button more = UiKit.button(host, p, moreOpen ? "More \u25b4" : "More \u25be", UiKit.PLAIN, null);
        Button web = UiKit.button(host, p, "More in the dashboard", UiKit.PLAIN, v -> openDashboard.accept("inbox"));
        web.setVisibility(moreOpen ? View.VISIBLE : View.GONE);
        more.setOnClickListener(v -> {
            moreOpen = !moreOpen;
            more.setText(moreOpen ? "More \u25b4" : "More \u25be");
            web.setVisibility(moreOpen ? View.VISIBLE : View.GONE);
        });
        bar.addView(more);
        column.addView(bar, UiKit.wide(host, 4));
        column.addView(web, UiKit.wide(host, 6));
        autopilot = new AutopilotView(host, p);
        column.addView(autopilot.view(), UiKit.wide(host, 4));
        projects = new InboxProjectBar(host, p, () -> {
            order = null;
            render();
        });
        column.addView(projects.view(), UiKit.wide(host, 4));
        ackAll = new AckAllBar(host, p, this::refresh);
        column.addView(ackAll.view(), UiKit.wide(host, 6));

        // a build only happens for a new look: the old cards carry the old colours, so they are made again by the next render
        if (list != null) list.removeAllViews();
        cards.clear();
        order = null;
        list = UiKit.column(host);
        recentLabel = UiKit.text(host, "Recent", 13, p.muted, true);
        empty = UiKit.text(host, "", 15, p.muted, false);
        empty.setPadding(0, UiKit.dp(host, 24), 0, UiKit.dp(host, 12));
        column.addView(list, UiKit.wide(host, 10));
        pcNotices = new OsNoticesView(host, p);
        column.addView(pcNotices.view(), UiKit.wide(host, 10));
        routines = new RoutinesView(host, p, r -> projects.shows(r), new RoutineGo(openPane, id -> openDashboard.accept("session/" + id)));
        column.addView(routines.view(), UiKit.wide(host, 10));
    }

    @Override
    protected void fetch() {
        Bg.run(host, () -> GateInfo.parse(NativeApi.get(host, "/api/gates")), (read, e) -> {
            if (read != null) {
                gates = read;
                loaded = true;
                readPanes();
                render();
                badgeChanged.run();
            }
            finished(e);
        });
        readProjects();
        pcNotices.fetch();
        autopilot.fetch();
    }

    /** The agents working in a question's project show under it, so a question has a face; nothing to read while none is open. */
    private void readPanes() {
        if (badge() == 0) return;
        Bg.run(host, () -> PaneInfo.parse(NativeApi.get(host, "/api/panes")), (read, e) -> {
            if (read == null) return;
            paneList = read;
            render();
        });
    }

    /** The routines name each question's project; they change rarely, so they are read less often than the questions. */
    private void readProjects() {
        long now = System.currentTimeMillis();
        if (now - scopeAt < SCOPE_MS) return;
        scopeAt = now;
        // a failed read keeps the last filter: the questions still show, unfiltered when there was none
        Bg.run(host, () -> NativeApi.get(host, "/api/routines"), (json, e) -> {
            if (json == null) return;
            try {
                scope = InboxScope.parse(json, System.currentTimeMillis());
            } catch (org.json.JSONException bad) {
                return;
            }
            routines.accept(json);
            render();
        });
    }

    @Override
    protected void render() {
        long now = System.currentTimeMillis();
        if (scope != null) {
            List<String> openRoutines = new ArrayList<>();
            for (GateInfo g : gates) if (g.open()) openRoutines.add(g.routine);
            projects.update(scope, openRoutines);
        }
        List<GateInfo> sorted = new ArrayList<>();
        for (GateInfo g : gates) if (g.open() && projects.shows(g.routine)) sorted.add(g);
        int open = sorted.size();
        ackAll.update(sorted);
        routines.render();
        for (GateInfo g : gates) if (!g.open() && projects.shows(g.routine)) sorted.add(g);
        count.setText(!loaded ? "Loading\u2026" : open > 0 ? open + " waiting for your answer" : "Nothing is waiting");
        count.setTextColor(open > 0 ? p.warn : p.muted);
        List<String> ids = new ArrayList<>();
        cards.keySet().retainAll(idsOf(gates));
        for (GateInfo g : sorted) {
            if (!g.open() && !ids.contains(RECENT)) ids.add(RECENT);
            ids.add(g.id);
            GateCard c = cards.get(g.id);
            if (c == null) {
                c = new GateCard(host, p, this, openPane);
                cards.put(g.id, c);
            }
            String folder = scope == null ? null : scope.folderOf(g.routine);
            c.update(g, now, folder, GatePanes.live(paneList, folder), paneList);
        }
        if (ids.equals(order)) return;
        order = ids;
        list.removeAllViews();
        if (ids.isEmpty()) {
            empty.setText(!loaded ? "" : gates.isEmpty() ? "No routine is asking anything." : "Nothing is asked in this project.");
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
