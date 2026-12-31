package us.ninosh.empi;

import android.app.Activity;
import android.view.View;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.json.JSONException;

import java.io.IOException;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.Set;

/** The past sessions of omp, agy and Claude Code, newest first, with the agent, open-now and routine filters; a tap previews one in place, a button opens the pane it is open in (web Sessions.tsx). */
final class SessionsScreen extends PollingScreen {
    private static final long PERIOD_MS = 10000;

    interface Hooks {
        void back();

        void openPane(String id);

        /** The dashboard's page for one session: its conversation. */
        void openSession(String id);

        /** The same, at the message `hit` of a search of what was said, with its `words` marked. */
        void openSessionAt(String id, String hit, long at, String words);
    }

    private final Hooks hooks;
    private final SessionsSubs subs;
    private final SessionsPeek peek;
    private final SessionsFilters filters;
    private final PaneListChips.Row chips;
    private final PaneListChips.Row routineChips;
    private List<SessionsLogic.Session> sessions;
    private Map<String, SessionsLogic.Open> open = Collections.emptyMap();
    private String raw = "";
    private String query = "";
    private String drawn = "";
    private boolean polled;
    private int limit = SessionsLogic.STEP;
    private SearchBox find;
    private TextView count;
    private TextView totals;
    private LinearLayout results;

    void showRoutine(String name) {
        filters.pickRoutine(name);
    }

    SessionsScreen(Activity host, Palette p, Hooks hooks) {
        super(host, p, PERIOD_MS);
        this.hooks = hooks;
        // a fold opening is not a poll: the page is rebuilt at once, whatever the key says
        subs = new SessionsSubs(host, p, () -> {
            drawn = "";
            render();
        }, hooks::openSession);
        peek = new SessionsPeek(host, p, () -> {
            drawn = "";
            render();
        });
        chips = new PaneListChips.Row(host);
        routineChips = new PaneListChips.Row(host);
        filters = new SessionsFilters(host, p, chips, routineChips, this::render);
        build();
    }

    @Override
    int badge() {
        return 0;
    }

    @Override
    protected void header() {
        LinearLayout bar = UiKit.row(host);
        Button back = UiKit.button(host, p, "\u2039 Back", UiKit.PLAIN, v -> hooks.back());
        back.setContentDescription("Back to the panes");
        bar.addView(back);
        bar.addView(UiKit.text(host, "Sessions", 18, p.text, true), UiKit.lp(-2, -2, UiKit.dp(host, 12), 0, 0, 0));
        column.addView(bar, UiKit.wide(host, 0));
        find = new SearchBox(host, p, "Search title, project, path", "search-recent.sessions", query, () -> {
            List<String> names = new ArrayList<>();
            if (sessions != null) for (SessionsLogic.Session s : sessions) names.add(s.project);
            return names;
        }, text -> {
            query = text;
            render();
        }).checked();
        column.addView(find.view(), UiKit.wide(host, 8));
        column.addView(new SessionsFind(host, p, hooks::openSessionAt).view(), UiKit.wide(host, 8));
        count = UiKit.text(host, "", 12, p.muted, false);
        column.addView(count, UiKit.wide(host, 4));
        column.addView(chips.view, UiKit.wide(host, 6));
        column.addView(routineChips.view, UiKit.wide(host, 6));
        totals = UiKit.text(host, "", 12, p.muted, false);
        column.addView(totals, UiKit.wide(host, 6));
        results = UiKit.column(host);
        column.addView(results, UiKit.wide(host, 4));
        drawn = "";
    }

    @Override
    protected void fetch() {
        int asked = limit;
        Bg.run(host, () -> {
            String list = NativeApi.get(host, "/api/sessions?limit=" + asked + "&children=titles");
            String now;
            try {
                now = NativeApi.get(host, "/api/sessions/open");
            } catch (IOException e) {
                // only the "open now" marks depend on it
                now = "";
            }
            return new String[] {list, now};
        }, (bodies, e) -> {
            if (bodies != null && !(bodies[0] + "\n" + bodies[1]).equals(raw)) {
                try {
                    sessions = SessionsLogic.parse(bodies[0]);
                    open = SessionsLogic.parseOpen(bodies[1]);
                    raw = bodies[0] + "\n" + bodies[1];
                    polled = true;
                    render();
                } catch (JSONException bad) {
                    finished(new NativeApi.Refusal("The server's answer was not understood.", 0));
                    return;
                }
            }
            finished(e);
        });
    }

    @Override
    protected void render() {
        boolean fromPoll = polled;
        polled = false;
        long now = System.currentTimeMillis();
        List<SessionsLogic.Session> all = sessions == null ? new ArrayList<>() : sessions;
        int openCount = 0;
        int routineCount = 0;
        for (SessionsLogic.Session s : all) {
            if (open.containsKey(s.id)) openCount++;
            if (!s.routine.isEmpty()) routineCount++;
        }
        Set<String> names = SessionsLogic.routineNames(all);
        // a stored filter that matches nothing yet (or no longer) must not hide the whole list
        boolean effOpen = filters.onlyOpen && (sessions == null || openCount > 0);
        boolean effRoutine = filters.onlyRoutine && (sessions == null || routineCount > 0);
        String which = sessions == null ? filters.routine : SessionsLogic.validRoutine(filters.routine, names);
        boolean searching = !query.trim().isEmpty();
        List<SessionsLogic.Session> shown = SessionsLogic.filter(all, filters.agent, effOpen, open, effRoutine, which, query);
        filters.update(all, openCount, routineCount, names, searching);
        find.count(shown.size());
        count.setVisibility(searching ? View.VISIBLE : View.GONE);
        count.setText(shown.size() + "/" + SessionsLogic.filter(all, filters.agent, effOpen, open, effRoutine, which, "").size());
        boolean capped = SessionsLogic.capped(shown, all, limit);
        totals.setVisibility(shown.isEmpty() ? View.GONE : View.VISIBLE);
        totals.setText(SessionsLogic.totals(shown, capped ? limit : 0));
        String key = raw + "|" + query + "|" + filters.agent + effOpen + effRoutine + which + "|" + limit + "|" + now / 60000;
        // a poll must not rebuild the page under a keyboard that is open
        if (key.equals(drawn) || fromPoll && host.getCurrentFocus() instanceof EditText) return;
        drawn = key;
        results.removeAllViews();
        if (sessions == null) results.addView(PaneTxFoot.note(host, "Loading sessions\u2026", p.muted));
        else if (all.isEmpty()) results.addView(PaneTxFoot.note(host, "No sessions found.", p.muted));
        else if (shown.isEmpty()) results.addView(PaneTxFoot.note(host, "No sessions match.", p.muted));
        Map<String, String> days = SessionsLogic.dayHeadings(shown, now);
        for (SessionsLogic.Session s : shown) {
            if (days.containsKey(s.id)) results.addView(UiKit.text(host, days.get(s.id), 13, p.muted, true), UiKit.wide(host, 12));
            results.addView(SessionsCard.build(host, p, s, open.get(s.id), now, hooks, subs, peek, query), UiKit.wide(host, 6));
        }
        if (capped && sessions != null) {
            Button more = UiKit.button(host, p, "Load more sessions", UiKit.PLAIN, v -> {
                limit += SessionsLogic.STEP;
                raw = "";
                refresh();
            });
            results.addView(more, UiKit.wide(host, 10));
        }
    }
}
