package us.ninosh.empi;

import android.app.Activity;
import android.text.Editable;
import android.text.TextWatcher;
import android.view.View;
import android.widget.EditText;
import android.widget.LinearLayout;

/** The Changes tab: a filter once the list is long, Conflicts and Staged, the commit box, then Changes and Untracked. */
final class GitChangesTab {
    private static final int SEARCH_FROM = 8;

    final LinearLayout view;
    private final Activity host;
    private final Palette p;
    private final EditText filter;
    private final LinearLayout topBox;
    private final LinearLayout restBox;
    private final GitCommitBox commit;
    private String query = "";
    private String lastKey = "";

    GitChangesTab(Activity host, Palette p, String draftKey, String base, GitCommitBox.Host commitHost, Runnable onFilter) {
        this.host = host;
        this.p = p;
        view = UiKit.column(host);
        filter = UiKit.field(host, p, "Filter changed files", false);
        filter.addTextChangedListener(new TextWatcher() {
            @Override
            public void beforeTextChanged(CharSequence s, int a, int b, int c) {}

            @Override
            public void onTextChanged(CharSequence s, int a, int b, int c) {}

            @Override
            public void afterTextChanged(Editable s) {
                query = s.toString();
                onFilter.run();
            }
        });
        view.addView(filter, UiKit.wide(host, 0));
        topBox = UiKit.column(host);
        view.addView(topBox, UiKit.wide(host, 0));
        commit = new GitCommitBox(host, p, draftKey, base, commitHost);
        view.addView(commit.view, UiKit.wide(host, 10));
        restBox = UiKit.column(host);
        view.addView(restBox, UiKit.wide(host, 0));
    }

    /** The commit went through: its draft is done with. */
    void sent() {
        commit.sent();
    }

    /** `raw` is the server's answer the files came from: the lists are rebuilt only when it, the filter, a diff or the look changed. */
    void render(GitLogic.Repo repo, GitDiffs diffs, String base, String raw, boolean busy, GitChanges.Actions actions, Runnable redraw) {
        filter.setVisibility(repo.files.size() >= SEARCH_FROM || !query.isEmpty() ? View.VISIBLE : View.GONE);
        boolean filtering = !query.trim().isEmpty();
        commit.update(GitLogic.sections(repo.files).staged.size(), busy, !filtering);
        String key = raw + "|" + query + "|" + busy + "|" + p.dark + "|" + diffs.state();
        if (key.equals(lastKey)) return;
        lastKey = key;
        GitLogic.Sections s = GitLogic.sections(GitLogic.filter(repo.files, query));
        topBox.removeAllViews();
        restBox.removeAllViews();
        GitChanges c = new GitChanges(host, p, diffs, base, redraw, actions, busy);
        c.top(topBox, s, filtering);
        c.rest(restBox, s, filtering);
        if (repo.files.isEmpty()) restBox.addView(UiKit.text(host, "Nothing to commit, working tree clean.", 14, p.muted, false), UiKit.wide(host, 8));
        else if (filtering && s.conflicts.isEmpty() && s.staged.isEmpty() && s.changes.isEmpty() && s.untracked.isEmpty()) restBox.addView(UiKit.text(host, "No changed file matches.", 14, p.muted, false), UiKit.wide(host, 8));
    }
}
