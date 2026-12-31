package us.ninosh.empi;

import android.app.Activity;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.json.JSONException;

import java.util.ArrayList;
import java.util.List;

/** Open a project folder in a new window, with an agent started in it, or hand it a list of issues (web Projects.tsx). */
final class ProjectsScreen extends PollingScreen {
    private static final long PERIOD_MS = 5000;

    interface Hooks {
        void back();

        void openPane(String id);

        /** A past session read in full, over this screen. */
        void openSession(String id);

        /** The live terminal page of a tmux pane. */
        void console(String id);
    }

    private final Hooks hooks;
    private final ProjectRow.State state = new ProjectRow.State();
    private ProjectsLogic.Listing listing;
    private String raw = "";
    private List<String> recent;
    private String query = "";
    private final ProjectsFilter filter;
    private final ProjectPeek peek;
    private String drawn = "";
    private SearchBox find;
    private TextView count;
    private TextView hint;
    private LinearLayout results;

    ProjectsScreen(Activity host, Palette p, Hooks hooks) {
        super(host, p, PERIOD_MS);
        this.hooks = hooks;
        filter = new ProjectsFilter(host, p, this::render);
        peek = new ProjectPeek(host, p, this::render);
        recent = ComposeHistory.unpackRecent(PaneListPrefs.text(host, ProjectsLogic.RECENT_KEY, "[]"));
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
        bar.addView(UiKit.text(host, "Open a project", 18, p.text, true), UiKit.lp(-2, -2, UiKit.dp(host, 12), 0, 0, 0));
        column.addView(bar, UiKit.wide(host, 0));
        find = new SearchBox(host, p, "Search projects", "search-recent.projects", query, this::names, text -> {
            query = text;
            render();
        }).checked();
        column.addView(find.view(), UiKit.wide(host, 10));
        count = UiKit.text(host, "", 12, p.muted, false);
        column.addView(count, UiKit.wide(host, 4));
        hint = UiKit.text(host, "", 12, p.muted, false);
        column.addView(hint, UiKit.wide(host, 4));
        column.addView(filter.view(), UiKit.wide(host, 8));
        results = UiKit.column(host);
        column.addView(results, UiKit.wide(host, 8));
    }

    private List<String> names() {
        List<String> out = new ArrayList<>(recent);
        if (listing != null) for (StewardAtProjects.Project q : listing.projects) out.add(q.name);
        return out;
    }

    @Override
    protected void fetch() {
        Bg.run(host, () -> NativeApi.get(host, "/api/projects"), (body, e) -> {
            if (body != null && !body.equals(raw)) {
                try {
                    listing = new ProjectsLogic.Listing(body);
                    raw = body;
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
        List<StewardAtProjects.Project> all = listing == null ? new ArrayList<>() : listing.projects;
        int openCount = 0;
        for (StewardAtProjects.Project q : all) if (q.open > 0) openCount++;
        boolean typed = !query.trim().isEmpty();
        filter.update(all.size(), openCount, typed, () -> find.setText(""));
        List<StewardAtProjects.Project> base = new ArrayList<>();
        for (StewardAtProjects.Project q : all) if (!filter.openOnly || q.open > 0) base.add(q);
        List<StewardAtProjects.Project> matching = ProjectsLogic.filter(base, query);
        count.setVisibility(typed ? View.VISIBLE : View.GONE);
        count.setText(matching.size() + "/" + base.size());
        find.count(matching.size());
        String opens = listing == null ? null : ProjectsLogic.openHint(listing.opens);
        hint.setVisibility(opens == null ? View.GONE : View.VISIBLE);
        hint.setText(opens == null ? "" : "\u25cf " + opens);
        String key = raw + "|" + query + "|" + filter.openOnly + "|" + recent + "|" + state.opening + "|" + state.checking + "|" + state.menu + "|" + state.noting
            + "|" + state.failName + "|" + state.failNote + "|" + state.noteBusy + "|" + peek.stamp();
        if (key.equals(drawn)) return;
        drawn = key;
        results.removeAllViews();
        if (listing == null) {
            results.addView(PaneTxFoot.note(host, "Loading projects\u2026", p.muted));
        } else if (matching.isEmpty()) {
            results.addView(PaneTxFoot.note(host, filter.openOnly || typed ? "No project matches." : "No project folders found.", p.muted));
        }
        for (ProjectsLogic.Entry e : ProjectsLogic.order(matching, recent)) results.addView(ProjectRow.build(host, p, e, state, actions, peek), UiKit.wide(host, 8));
    }

    private void remember(String name) {
        recent = ComposeHistory.pushRecent(recent, name);
        PaneListPrefs.setText(host, ProjectsLogic.RECENT_KEY, ComposeHistory.packRecent(recent));
    }

    private final ProjectRow.Actions actions = new ProjectRow.Actions() {
        @Override
        public void peek(String name) {
            peek.toggle(name);
        }

        @Override
        public void openPane(String id) {
            hooks.openPane(id);
        }

        @Override
        public void openSession(String id) {
            hooks.openSession(id);
        }

        @Override
        public void open(StewardAtProjects.Project project, String agent, boolean console) {
            state.menu = null;
            state.opening = project.name;
            state.checking = null;
            state.failName = null;
            render();
            Runnable checking = () -> host.runOnUiThread(() -> {
                state.checking = project.name;
                state.opening = null;
                render();
            });
            Bg.run(host, () -> ProjectOpen.open(host, project, agent, checking), (r, e) -> {
                state.opening = null;
                state.checking = null;
                if (r == null || r.paneId == null) {
                    state.failName = project.name;
                    state.failNote = r == null ? String.valueOf(e == null ? "" : e.getMessage()) : r.note;
                    render();
                    return;
                }
                remember(project.name);
                render();
                if (console && !ProjectsLogic.rexPane(r.paneId)) hooks.console(r.paneId);
                else hooks.openPane(r.paneId);
            });
        }

        @Override
        public void menu(String name) {
            state.menu = name;
            render();
        }

        @Override
        public void issues(String name) {
            state.menu = null;
            state.noting = name == null || name.equals(state.noting) ? null : name;
            state.noteText = "";
            state.failName = null;
            render();
        }

        @Override
        public void send(StewardAtProjects.Project project) {
            String text = state.noteText;
            state.noteBusy = true;
            state.failName = null;
            render();
            Bg.run(host, () -> ProjectOpen.note(host, project.name, text), (r, e) -> {
                state.noteBusy = false;
                if (r == null || r.paneId == null) {
                    state.failName = project.name;
                    state.failNote = r == null ? String.valueOf(e == null ? "" : e.getMessage()) : r.note;
                    render();
                    return;
                }
                remember(project.name);
                // an agent still starting or mid-question gets the note in its message box instead of typed into it
                if (!r.sent) new ComposeStore(host).saveDraft(r.paneId, text, System.currentTimeMillis());
                state.noting = null;
                state.noteText = "";
                render();
                hooks.openPane(r.paneId);
            });
        }
    };
}
