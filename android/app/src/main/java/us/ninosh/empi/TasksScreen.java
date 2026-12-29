package us.ninosh.empi;

import android.app.Activity;
import android.view.View;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/** The tasks on each project's board: filter, search, set a status, send one to an agent, read its notes (web Tasks.tsx). */
final class TasksScreen extends PollingScreen {
    private static final long PERIOD_MS = 5000;

    interface Hooks {
        void back();

        void openPane(String id);

        void openStats();
    }

    private final Hooks hooks;
    private final TasksFilter filter;
    private final TaskPanel.State state = new TaskPanel.State();
    private final Set<String> opened = new HashSet<>();
    private TasksLogic.Listing listing;
    private String raw = "";
    private String query = "";
    private String drawn = "";
    private boolean polled;
    private SearchBox find;
    private TextView count;
    private TextView failed;
    private LinearLayout results;
    private UsageToday usage;

    TasksScreen(Activity host, Palette p, Hooks hooks) {
        super(host, p, PERIOD_MS);
        this.hooks = hooks;
        filter = new TasksFilter(host, p, this::changed);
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
        bar.addView(UiKit.text(host, "Tasks", 18, p.text, true), UiKit.lp(-2, -2, UiKit.dp(host, 12), 0, 0, 0));
        column.addView(bar, UiKit.wide(host, 0));
        usage = new UsageToday(host, p, hooks::openStats);
        column.addView(usage.view(), UiKit.wide(host, 8));
        column.addView(filter.view(), UiKit.wide(host, 8));
        failed = UiKit.text(host, "", 13, p.bad, false);
        column.addView(failed, UiKit.wide(host, 6));
        find = new SearchBox(host, p, "Search tasks", "search-recent.tasks", query, () -> TasksLogic.names(listing), text -> {
            query = text;
            render();
        }).checked();
        column.addView(find.view(), UiKit.wide(host, 8));
        count = UiKit.text(host, "", 12, p.muted, false);
        column.addView(count, UiKit.wide(host, 4));
        results = UiKit.column(host);
        column.addView(results, UiKit.wide(host, 4));
        drawn = "";
    }

    /** A filter was picked: the list on screen is of the old one, so read again now. */
    private void changed() {
        raw = "";
        state.close(null);
        refresh();
        render();
    }

    @Override
    protected void fetch() {
        String status = filter.status;
        String asked = filter.project;
        usage.refresh();
        Bg.run(host, () -> TaskCalls.list(host, status, asked), (body, e) -> {
            if (body != null && !body.equals(raw) && status.equals(filter.status) && asked.equals(filter.project)) {
                try {
                    listing = new TasksLogic.Listing(body);
                    raw = body;
                    polled = true;
                    render();
                } catch (JSONException bad) {
                    finished(new NativeApi.Refusal("The server's answer was not understood.", 0));
                    return;
                }
            }
            finished(e);
            readOpen();
        });
    }

    private TasksLogic.Task byId(String id) {
        if (listing != null) for (TasksLogic.Task t : listing.tasks) if (t.id.equals(id)) return t;
        return null;
    }

    private String projectOf(TasksLogic.Task t) {
        return t.project != null ? t.project : listing == null ? "" : listing.project;
    }

    /** What the open task shows beyond the list: the board's detail and the agents it can go to. */
    private void readOpen() {
        TasksLogic.Task t = state.openId == null ? null : byId(state.openId);
        if (t == null) return;
        String id = t.id;
        String project = projectOf(t);
        Bg.run(host, () -> new Object[] {TaskCalls.detail(host, project, id), TaskCalls.panes(host)}, (got, e) -> {
            if (!id.equals(state.openId)) return;
            if (got == null) {
                if (state.detail == null) state.detailError = String.valueOf(e == null ? "" : e.getMessage());
            } else {
                state.detail = (JSONObject) got[0];
                @SuppressWarnings("unchecked") List<PaneInfo> panes = (List<PaneInfo>) got[1];
                state.panes = panes;
                state.detailError = null;
            }
            polled = true;
            render();
        });
    }

    private final TasksList.Rows rows = new TasksList.Rows() {
        @Override
        public void feature(String key) {
            if (!opened.remove(key)) opened.add(key);
            render();
        }

        @Override
        public void task(TasksLogic.Task t) {
            state.close(t.id.equals(state.openId) ? null : t.id);
            render();
            readOpen();
        }

        @Override
        public View panel(TasksLogic.Task t) {
            return TaskPanel.build(host, p, t, projectOf(t), state, new TaskActions(host, state, t, projectOf(t), TasksScreen.this::render, TasksScreen.this::refresh, TasksScreen.this::readOpen, hooks::openPane));
        }
    };

    @Override
    protected void render() {
        boolean fromPoll = polled;
        polled = false;
        List<TasksLogic.Task> all = listing == null ? new ArrayList<>() : listing.tasks;
        String shown = listing == null || listing.project.isEmpty() ? filter.project : listing.project;
        filter.update(listing == null ? new ArrayList<>() : listing.projects, shown);
        boolean filtering = !query.trim().isEmpty();
        List<TasksLogic.Task> matching = TasksLogic.filter(all, query);
        count.setVisibility(filtering && listing != null ? View.VISIBLE : View.GONE);
        count.setText(matching.size() + " of " + all.size());
        find.count(matching.size());
        boolean bad = listing != null && !listing.failed.isEmpty();
        failed.setVisibility(bad ? View.VISIBLE : View.GONE);
        failed.setText(bad ? "Could not read the tasks of " + String.join(", ", listing.failed) + "." : "");
        String key = raw + "|" + query + "|" + filter.status + "|" + filter.project + "|" + opened + "|" + state.openId + "|" + state.message + "|" + state.sentTo
            + "|" + state.noteBusy + "|" + state.noteError + "|" + state.detail + "|" + state.detailError + "|" + state.paneKey();
        // a poll must not rebuild the page under a keyboard that is open
        if (key.equals(drawn) || fromPoll && host.getCurrentFocus() instanceof EditText) return;
        drawn = key;
        results.removeAllViews();
        if (listing == null) {
            results.addView(PaneTxFoot.note(host, "Loading tasks\u2026", p.muted));
        } else if (matching.isEmpty()) {
            results.addView(PaneTxFoot.note(host, filtering ? "No " + (filter.status.equals("all") ? "" : filter.status + " ") + "task matches." : "No tasks.", p.muted));
            if (filtering) results.addView(filter.loosen(listing, () -> find.setText("")), UiKit.wide(host, 6));
        }
        TasksList.build(host, p, results, TasksLogic.group(matching), filtering, opened, state.openId, rows);
    }
}
