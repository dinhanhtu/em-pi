package us.ninosh.empi;

import android.app.Activity;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.json.JSONException;

/**
 * One pane's Git page (web GitView.tsx): the branch and what is ahead or behind, Fetch, Pull and Push, the branches, the
 * changed files with Stage and Unstage and a commit box, the History of commits and the project's Markdown Docs. Diagram
 * pages and asking the agent for the commit message stay on the dashboard.
 */
final class GitScreen extends PollingScreen {
    private static final long PERIOD_MS = 4000;

    interface Hooks {
        void back();

        /** The dashboard's own page for this pane's Git, for diagram pages and the commit message's help. */
        void openWeb(String view);
    }

    private final Hooks hooks;
    private GitDiffs diffs;
    private String paneId;
    private String base = "";
    private GitLogic.Repo repo;
    private boolean loaded;
    private boolean busy;
    private boolean moreOpen;
    private String tab = GitDocsLogic.CHANGES;
    private String raw = "";
    private TextView title;
    private TextView line;
    private TextView meta;
    private TextView status;
    private TextView empty;
    private GitTabs tabs;
    private LinearLayout controls;
    private GitChangesTab changes;
    private GitSyncRow sync;
    private GitBranchesPanel branches;
    private GitHistory log;
    private GitDocs docs;

    GitScreen(Activity host, Palette p, Hooks hooks) {
        super(host, p, PERIOD_MS);
        this.hooks = hooks;
        diffs = new GitDiffs(host);
        build();
    }

    @Override
    int badge() {
        return 0;
    }

    /** Shows this pane's repository; read again from scratch. */
    void open(String id) {
        paneId = id;
        base = GitLogic.base(id);
        repo = null;
        loaded = false;
        busy = false;
        raw = "";
        diffs = new GitDiffs(host);
        tab = GitDocsLogic.tab(PaneListPrefs.text(host, GitLogic.TAB_KEY, GitDocsLogic.CHANGES));
        build();
    }

    private void say(String text, boolean bad) {
        status.setText(text == null ? "" : text);
        status.setTextColor(bad ? p.bad : p.ok);
        status.setVisibility(text == null ? View.GONE : View.VISIBLE);
    }

    @Override
    protected void header() {
        LinearLayout bar = UiKit.row(host);
        bar.addView(UiKit.button(host, p, "\u2039 Back", UiKit.PLAIN, v -> hooks.back()));
        title = UiKit.text(host, "Git", 18, p.text, true);
        LinearLayout.LayoutParams grow = UiKit.lp(0, -2, UiKit.dp(host, 12), 0, 0, 0);
        grow.weight = 1f;
        bar.addView(title, grow);
        // the dashboard link folds behind one chip, as on the Panes list
        Button more = UiKit.button(host, p, moreOpen ? "More \u25b4" : "More \u25be", UiKit.PLAIN, null);
        Button web = UiKit.button(host, p, "Diagram pages and commit help on the dashboard", UiKit.PLAIN, v -> hooks.openWeb("git/" + paneId));
        web.setVisibility(moreOpen ? View.VISIBLE : View.GONE);
        more.setOnClickListener(v -> {
            moreOpen = !moreOpen;
            more.setText(moreOpen ? "More \u25b4" : "More \u25be");
            web.setVisibility(moreOpen ? View.VISIBLE : View.GONE);
        });
        bar.addView(more);
        column.addView(bar, UiKit.wide(host, 0));
        column.addView(web, UiKit.wide(host, 6));
        line = UiKit.text(host, "", 15, p.text, true);
        column.addView(line, UiKit.wide(host, 8));
        meta = UiKit.text(host, "", 12, p.muted, false);
        meta.setTextIsSelectable(true);
        column.addView(meta, UiKit.wide(host, 2));
        status = UiKit.text(host, "", 13, p.bad, false);
        status.setVisibility(View.GONE);
        column.addView(status, UiKit.wide(host, 6));
        empty = UiKit.text(host, "", 14, p.muted, false);
        column.addView(empty, UiKit.wide(host, 8));
        controls = UiKit.column(host);
        controls.setVisibility(View.GONE);
        column.addView(controls, UiKit.wide(host, 0));
        sync = new GitSyncRow(host, p, () -> repo, new GitSyncRow.Host() {
            @Override
            public void send(String body) {
                act(body, null);
            }

            @Override
            public void toggleBranches() {
                if (branches.isOpen()) branches.done();
                else branches.open();
            }
        });
        controls.addView(sync.view, UiKit.wide(host, 8));
        branches = new GitBranchesPanel(host, p, base, name -> act(GitLogic.branch("switch", name), branches::done), name -> act(GitLogic.branch("create", name), branches::done));
        controls.addView(branches.view, UiKit.wide(host, 6));
        tabs = new GitTabs(host, p, this::pick);
        controls.addView(tabs.view, UiKit.wide(host, 8));
        changes = new GitChangesTab(host, p, "git-commit:" + paneId, base, message -> act(GitLogic.commit(message), changes::sent), this::render);
        controls.addView(changes.view, UiKit.wide(host, 0));
        log = new GitHistory(host, p, base);
        controls.addView(log.view, UiKit.wide(host, 6));
        docs = new GitDocs(host, p, base, this::scrollTo, md -> new GitDocFind(host, p, md, scroller(), column).view());
        controls.addView(docs.view, UiKit.wide(host, 6));
    }

    private void pick(String next) {
        tab = next;
        PaneListPrefs.setText(host, GitLogic.TAB_KEY, tab);
        render();
    }

    @Override
    protected void fetch() {
        String at = paneId;
        if (at == null) {
            finished(null);
            return;
        }
        Bg.run(host, () -> NativeApi.get(host, base), (body, e) -> {
            if (body != null && at.equals(paneId)) {
                try {
                    repo = GitLogic.repo(body);
                    loaded = true;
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
        if (changes == null || paneId == null) return;
        title.setText(repo == null ? "Git" : "Git \u00b7 " + repo.name);
        controls.setVisibility(repo == null ? View.GONE : View.VISIBLE);
        empty.setVisibility(repo == null ? View.VISIBLE : View.GONE);
        empty.setText(loaded ? "This pane is not in a git repository." : "Reading the repository\u2026");
        if (repo == null) return;
        line.setText(GitLogic.branchLine(repo));
        meta.setText(GitLogic.remoteLines(repo));
        sync.update(repo, busy);
        tabs.show(tab);
        boolean onChanges = GitDocsLogic.CHANGES.equals(tab);
        changes.view.setVisibility(onChanges ? View.VISIBLE : View.GONE);
        if (GitDocsLogic.HISTORY.equals(tab)) log.show();
        else log.hide();
        if (GitDocsLogic.DOCS.equals(tab)) docs.show();
        else docs.hide();
        if (onChanges) changes.render(repo, diffs, base, raw, busy, GitChanges.sending(body -> act(body, null)), this::render);
    }

    /** Sends one action; the files and the diffs are read again whether git did it or not. */
    private void act(String body, Runnable ok) {
        if (busy || body == null) return;
        String at = paneId;
        busy = true;
        say(null, false);
        branches.busy(true);
        render();
        Bg.run(host, () -> NativeApi.post(host, base, body), (answer, e) -> {
            if (!at.equals(paneId)) return;
            busy = false;
            branches.busy(false);
            if (e == null) {
                say(GitLogic.note(answer), false);
                if (ok != null) ok.run();
                log.changed();
            } else {
                say(GitLogic.words(e), true);
            }
            diffs.reload(this::render);
            refresh();
        });
    }
}
