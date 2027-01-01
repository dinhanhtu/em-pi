package us.ninosh.empi;

import android.app.Activity;
import android.app.AlertDialog;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.json.JSONException;

import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * The global Console (web GlobalConsole.tsx): a project folder, a command box and the runs below it, newest first, since the
 * box is above them, completing from the host's shell history. A run can be named and a finished one shared as a link, and a file
 * sent from the phone or one changed lately goes into the command. The terminal is a shell pane on the native pane page.
 */
final class ConsoleScreen extends PollingScreen {
    private static final long PERIOD_MS = 1000;

    interface Hooks {
        void back();

        /** The shell pane of this folder, for the terminal. */
        void openPane(String id);
    }

    private final Hooks hooks;
    /** True for a pane's own Console, which has no project to pick: the pane names the folder. */
    private final boolean ofPane;
    private String paneId;
    private final Map<String, String> whole = new HashMap<>();
    private final Set<String> folded = new HashSet<>();
    private final ConsoleActions actions;
    private final ConsoleFind find;
    private List<String> names;
    private String project;
    private ConsoleLogic.Listing listing;
    private String raw = "";
    private String lastKey = "";
    private boolean sending;
    private boolean moreOpen;
    private boolean opening;
    private TextView error;
    private TextView where;
    private ConsoleBox box;
    private LinearLayout runs;

    ConsoleScreen(Activity host, Palette p, Hooks hooks, boolean ofPane) {
        super(host, p, PERIOD_MS);
        this.hooks = hooks;
        this.ofPane = ofPane;
        actions = new ConsoleActions(host, new ConsoleActions.Ctx() {
            @Override
            public String base() {
                return ConsoleScreen.this.base();
            }

            @Override
            public String paneId() {
                return paneId;
            }

            @Override
            public void say(String problem) {
                ConsoleScreen.this.say(problem);
            }

            @Override
            public void refresh() {
                ConsoleScreen.this.refresh();
            }

            @Override
            public void render() {
                ConsoleScreen.this.render();
            }

            @Override
            public void edit(String command) {
                box.edit(command);
            }

            @Override
            public void run(String command) {
                ConsoleScreen.this.run(command, false);
            }
        }, folded, whole);
        find = new ConsoleFind(host, this::render);
        build();
    }

    @Override
    int badge() {
        return 0;
    }

    /** Where the runs are: the pane's folder, or the chosen project's; null while there is none. */
    private String base() {
        if (ofPane) return paneId == null ? null : ConsoleLogic.paneBase(paneId);
        return project == null ? null : ConsoleLogic.base(project);
    }

    /** Shows this pane's Console; read again from scratch. */
    void open(String id) {
        paneId = id;
        listing = null;
        raw = "";
        whole.clear();
        folded.clear();
        sending = false;
        build();
        String waiting = ConsoleDraft.take(id);
        if (waiting != null) box.put(waiting);
    }

    private void say(String problem) {
        error.setText(problem == null ? "" : problem);
        error.setVisibility(problem == null ? View.GONE : View.VISIBLE);
    }

    @Override
    protected void header() {
        LinearLayout bar = UiKit.row(host);
        bar.addView(UiKit.button(host, p, ofPane ? "\u2039 Pane" : "\u2039 Back", UiKit.PLAIN, v -> hooks.back()));
        LinearLayout.LayoutParams title = UiKit.lp(0, -2, UiKit.dp(host, 12), 0, 0, 0);
        title.weight = 1f;
        bar.addView(UiKit.text(host, "Console", 18, p.text, true), title);
        // Clear log and Terminal fold behind one chip, as on the Panes list
        Button more = UiKit.button(host, p, moreOpen ? "More \u25b4" : "More \u25be", UiKit.PLAIN, null);
        LinearLayout extra = UiKit.column(host);
        extra.addView(UiKit.button(host, p, "Clear log", UiKit.PLAIN, v -> clearLog()));
        extra.addView(UiKit.button(host, p, "Terminal", UiKit.PLAIN, v -> terminal()), UiKit.wide(host, 6));
        extra.setVisibility(moreOpen ? View.VISIBLE : View.GONE);
        more.setOnClickListener(v -> {
            moreOpen = !moreOpen;
            more.setText(moreOpen ? "More \u25b4" : "More \u25be");
            extra.setVisibility(moreOpen ? View.VISIBLE : View.GONE);
        });
        bar.addView(UiKit.button(host, p, "Find", UiKit.PLAIN, v -> find.toggle()), UiKit.lp(-2, -2, 0, 0, UiKit.dp(host, 6), 0));
        bar.addView(more);
        column.addView(bar, UiKit.wide(host, 0));
        column.addView(extra, UiKit.wide(host, 6));
        column.addView(find.build(p), UiKit.wide(host, 6));
        if (!ofPane) column.addView(ConsolePicker.build(host, p, names, project, this::pick), UiKit.wide(host, 8));
        where = UiKit.text(host, "", 12, p.muted, false);
        column.addView(where, UiKit.wide(host, 2));
        error = UiKit.text(host, "", 13, p.bad, false);
        error.setVisibility(View.GONE);
        column.addView(error, UiKit.wide(host, 6));
        box = new ConsoleBox(host, p, new ConsoleBox.Host() {
            @Override
            public void run(String command) {
                ConsoleScreen.this.run(command, true);
            }

            @Override
            public void send(String line) {
                tell(null, line);
            }

            @Override
            public void interrupt() {
                tell("interrupt", null);
            }

            @Override
            public List<String> history() {
                return listing == null ? new java.util.ArrayList<>() : ConsoleLogic.history(listing.runs);
            }

            @Override
            public String base() {
                return ConsoleScreen.this.base();
            }

            @Override
            public void say(String problem) {
                ConsoleScreen.this.say(problem);
            }
        }, box);
        box.busy(sending);
        column.addView(box.view, UiKit.wide(host, 6));
        runs = UiKit.column(host);
        column.addView(runs, UiKit.wide(host, 8));
        lastKey = "";
    }

    private void pick(String name) {
        if (name.equals(project)) return;
        project = name;
        PaneListPrefs.setText(host, ConsoleLogic.LAST_KEY, name);
        listing = null;
        raw = "";
        whole.clear();
        folded.clear();
        say(null);
        render();
        refresh();
    }

    @Override
    protected void fetch() {
        if (ofPane || names != null) {
            readRuns();
            return;
        }
        Bg.run(host, () -> ConsoleLogic.projectNames(NativeApi.get(host, "/api/projects")), (list, e) -> {
            if (list == null) {
                finished(e);
                return;
            }
            names = ConsoleLogic.order(list, PaneListPrefs.text(host, ConsoleLogic.LAST_KEY, ""));
            project = names.isEmpty() ? null : names.get(0);
            build();
            readRuns();
        });
    }

    private void readRuns() {
        String at = base();
        if (at == null) {
            render();
            finished(null);
            return;
        }
        Bg.run(host, () -> NativeApi.get(host, at), (body, e) -> {
            if (body != null && at.equals(base())) {
                try {
                    listing = new ConsoleLogic.Listing(body);
                    raw = body;
                } catch (JSONException bad) {
                    finished(new NativeApi.Refusal("The server's answer was not understood.", 0));
                    return;
                }
                render();
            }
            finished(e);
        });
    }

    @Override
    protected void render() {
        if (runs == null) return;
        boolean live = listing != null && listing.anyRunning();
        box.answering(live);
        where.setText(listing == null ? "" : listing.cwd);
        long now = System.currentTimeMillis();
        // a running command's clock moves every second, so the cards are made again then; a quiet list is left alone
        String key = raw + "|" + folded + "|" + whole.keySet() + "|" + p.dark + "|" + base() + "|" + (live ? now / 1000 : 0) + "|" + find.key();
        if (key.equals(lastKey)) return;
        lastKey = key;
        runs.removeAllViews();
        String note = !ofPane && names != null && names.isEmpty() ? "No project folders to run commands in."
            : listing == null ? "Reading\u2026" : listing.runs.isEmpty() ? "Nothing has been run here yet." : null;
        if (note != null) runs.addView(UiKit.text(host, note, 14, p.muted, false));
        if (listing == null) return;
        String[] shown = new String[listing.runs.size()];
        for (int i = 0; i < shown.length; i++) {
            ConsoleLogic.Run r = listing.runs.get(i);
            String all = r.running() ? null : whole.get(r.id);
            shown[i] = folded.contains(r.id) ? null : all != null ? all : r.output;
        }
        ConsoleFind.Look[] looks = find.looks(shown);
        for (int i = 0; i < shown.length; i++) {
            ConsoleLogic.Run r = listing.runs.get(i);
            String all = r.running() ? null : whole.get(r.id);
            runs.addView(ConsoleRunCard.build(host, p, r, all != null ? all : r.output, all != null, folded.contains(r.id), now, actions, looks[i]), UiKit.wide(host, 10));
        }
    }

    private void run(String command, boolean fromBox) {
        String at = base();
        if (at == null || sending || !ConsoleLogic.canRun(command)) return;
        if (ConsoleLogic.needsTerminal(command)) {
            inShell(command.trim(), fromBox);
            return;
        }
        sending = true;
        box.busy(true);
        Bg.run(host, () -> NativeApi.post(host, at, ConsoleLogic.commandBody(command)), (body, e) -> {
            sending = false;
            box.busy(false);
            say(e == null ? null : ConsoleLogic.words(e));
            if (e == null && fromBox) box.sent();
            refresh();
        });
    }

    /** The input of the newest command that still runs: a line of text, or a key such as ^C. */
    private void tell(String key, String line) {
        ConsoleLogic.Run r = null;
        if (listing != null) {
            for (ConsoleLogic.Run x : listing.runs) {
                if (x.running()) {
                    r = x;
                    break;
                }
            }
        }
        if (r == null) return;
        String at = base() + "/" + r.id + "/input";
        actions.write(() -> NativeApi.post(host, at, line != null ? ConsoleLogic.lineBody(line) : ConsoleLogic.keyBody(key)));
    }

    /** A command that runs sudo goes to the project's shell pane, typed at its prompt, and that pane opens: the log has no terminal for the password. */
    private void inShell(String command, boolean fromBox) {
        String name = ofPane ? ConsoleShell.projectOf(listing) : project;
        if (opening) return;
        if (name == null) {
            say("Still reading the folder; try again in a moment.");
            return;
        }
        opening = true;
        sending = true;
        box.busy(true);
        say(null);
        ConsoleShell.open(host, name, (id, problem) -> {
            if (id == null) {
                finishShell(fromBox, problem, null);
                return;
            }
            Bg.run(host, () -> NativeApi.post(host, ConsoleShell.typing(id), ConsoleLogic.lineBody(command)), (body, e) -> finishShell(fromBox, e == null ? null : ConsoleLogic.words(e), e == null ? id : null));
        });
    }

    private void finishShell(boolean fromBox, String problem, String paneId) {
        opening = false;
        sending = false;
        box.busy(false);
        say(problem);
        if (paneId == null) return;
        if (fromBox) box.sent();
        hooks.openPane(paneId);
    }

    /** A real shell for the commands that ask something, which the log cannot answer; a second tap while it opens does nothing. */
    private void terminal() {
        String name = ofPane ? ConsoleShell.projectOf(listing) : project;
        if (opening) return;
        if (name == null) {
            say("Still reading the folder; try again in a moment.");
            return;
        }
        opening = true;
        say(null);
        ConsoleShell.open(host, name, (id, problem) -> {
            opening = false;
            if (id == null) say(problem);
            else hooks.openPane(id);
        });
    }

    private void clearLog() {
        String at = base();
        if (at == null) return;
        new AlertDialog.Builder(host).setMessage("Remove every run that is not pinned or still running?")
            .setPositiveButton("Clear log", (d, w) -> actions.write(() -> NativeApi.delete(host, at)))
            .setNegativeButton("Cancel", null).show();
    }
}
