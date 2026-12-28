package us.ninosh.empi;

import android.app.Activity;
import android.os.Handler;
import android.os.Looper;
import android.text.Editable;
import android.text.TextWatcher;
import android.view.View;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * The History tab (web GitLog.tsx): the current branch's commits newest first, a page at a time, narrowed by a search of
 * message and author. A commit opens to its message and files, and a file to its change. The path, date and "only this
 * file" filters stay on the dashboard.
 */
final class GitHistory {
    private static final long TYPING_MS = 300;

    final LinearLayout view;
    private final Activity host;
    private final Palette p;
    private final String base;
    private final EditText search;
    private final LinearLayout list;
    private final GitDiffs diffs;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final List<GitLog.Commit> commits = new ArrayList<>();
    private final Map<String, GitLog.Detail> details = new HashMap<>();
    private String query = "";
    private String open;
    private String problem;
    private boolean more;
    private boolean loading;
    private boolean asked;
    private int generation;

    GitHistory(Activity host, Palette p, String base) {
        this.host = host;
        this.p = p;
        this.base = base;
        diffs = new GitDiffs(host);
        view = UiKit.column(host);
        view.setVisibility(View.GONE);
        search = UiKit.field(host, p, "Search messages and authors", false);
        search.addTextChangedListener(new TextWatcher() {
            @Override
            public void beforeTextChanged(CharSequence s, int a, int b, int c) {}

            @Override
            public void onTextChanged(CharSequence s, int a, int b, int c) {}

            @Override
            public void afterTextChanged(Editable s) {
                // wait for a pause in typing before asking git
                handler.removeCallbacksAndMessages(null);
                handler.postDelayed(() -> {
                    if (!s.toString().trim().equals(query.trim())) load(0, s.toString());
                }, TYPING_MS);
            }
        });
        view.addView(search, UiKit.wide(host, 0));
        list = UiKit.column(host);
        view.addView(list, UiKit.wide(host, 6));
    }

    /** The tab is on screen: the first page is read once. */
    void show() {
        view.setVisibility(View.VISIBLE);
        if (!asked) load(0, query);
    }

    void hide() {
        view.setVisibility(View.GONE);
    }

    /** A commit, pull or switch went through: what was read is old, so it is read again (now if shown, else when next shown). */
    void changed() {
        details.clear();
        if (view.getVisibility() == View.VISIBLE) load(0, query);
        else asked = false;
    }

    private void load(int skip, String q) {
        asked = true;
        int mine = ++generation;
        loading = true;
        if (skip == 0) open = null;
        query = q;
        draw();
        Bg.run(host, () -> new GitLog.Page(NativeApi.get(host, GitLog.page(base, skip, q))), (page, e) -> {
            if (mine != generation) return;
            loading = false;
            if (page == null) {
                if (skip == 0) commits.clear();
                more = false;
                problem = GitLogic.words(e);
            } else {
                if (skip == 0) commits.clear();
                commits.addAll(page.commits);
                more = page.more;
                problem = null;
            }
            draw();
        });
    }

    private void openCommit(GitLog.Commit c) {
        open = c.hash.equals(open) ? null : c.hash;
        draw();
        if (open == null || details.containsKey(open)) return;
        String hash = open;
        Bg.run(host, () -> new GitLog.Detail(NativeApi.get(host, GitLog.commit(base, hash))), (d, e) -> {
            if (d != null) details.put(hash, d);
            else problem = GitLogic.words(e);
            draw();
        });
    }

    private void draw() {
        list.removeAllViews();
        if (problem != null) list.addView(UiKit.text(host, problem, 13, p.bad, false), UiKit.wide(host, 4));
        if (!loading && problem == null && commits.isEmpty()) list.addView(UiKit.text(host, GitLog.none(query), 14, p.muted, false));
        long now = System.currentTimeMillis();
        for (GitLog.Commit c : commits) {
            list.addView(row(c, now), UiKit.wide(host, 6));
            if (c.hash.equals(open)) list.addView(detail(c), UiKit.wide(host, 2));
        }
        if (loading) list.addView(UiKit.text(host, "Loading\u2026", 14, p.muted, false), UiKit.wide(host, 6));
        if (more && !loading) list.addView(UiKit.button(host, p, "Older commits", UiKit.PLAIN, v -> load(commits.size(), query)), UiKit.wide(host, 8));
    }

    private View row(GitLog.Commit c, long now) {
        Card card = new Card(host);
        card.style(p, p.accent, 0.04f, false);
        card.body.addView(UiKit.text(host, c.subject.isEmpty() ? "(no message)" : c.subject, 15, p.text, true));
        String line = c.shortHash + " \u00b7 " + c.author + " \u00b7 " + GitLog.age(c.date, now);
        card.body.addView(UiKit.text(host, line, 12, p.muted, false), UiKit.wide(host, 2));
        if (!c.refs.isEmpty()) card.body.addView(UiKit.text(host, String.join("  \u00b7  ", c.refs), 12, p.accentText, false), UiKit.wide(host, 2));
        card.setOnClickListener(v -> openCommit(c));
        card.setContentDescription(c.subject + ", " + line + (c.hash.equals(open) ? ", open" : ", shows its files"));
        return card;
    }

    private View detail(GitLog.Commit c) {
        LinearLayout box = UiKit.column(host);
        GitLog.Detail d = details.get(c.hash);
        if (d == null) {
            box.addView(UiKit.text(host, "Loading\u2026", 13, p.muted, false));
            return box;
        }
        if (!d.body.isEmpty()) {
            TextView body = UiKit.text(host, d.body, 13, p.text, false);
            body.setTextIsSelectable(true);
            box.addView(body, UiKit.wide(host, 4));
        }
        String message = d.body.isEmpty() ? c.subject : c.subject + "\n\n" + d.body;
        box.addView(UiKit.bar(host, PaneReplyCopy.button(host, p, "Copy hash", () -> c.hash), PaneReplyCopy.button(host, p, "Copy message", () -> message)), UiKit.wide(host, 4));
        if (d.files.isEmpty()) box.addView(UiKit.text(host, "No file changes (an empty or merge commit).", 13, p.muted, false), UiKit.wide(host, 4));
        for (GitLog.Changed f : d.files) {
            String key = "c|" + c.hash + "|" + f.path;
            String url = GitLog.commitFile(base, c.hash, f.path);
            box.addView(GitFileRow.build(host, p, f.status, f.shown(), null, true, null, () -> diffs.toggle(key, url, this::draw), diffs.isOpen(key) ? diffs.view(p, key) : null), UiKit.wide(host, 2));
        }
        return box;
    }
}
