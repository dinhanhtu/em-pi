package us.ninosh.empi;

import android.app.Activity;
import android.widget.Button;
import android.widget.LinearLayout;

import java.util.List;

/** The Changes tab's file lists (web GitFiles.tsx): Conflicts and Staged above the commit box, Changes and Untracked below it. */
final class GitChanges {
    interface Actions {
        void stage(String path);

        void unstage(String path);

        void all(String action);
    }

    /** The actions as request bodies handed to `send`. */
    static Actions sending(java.util.function.Consumer<String> send) {
        return new Actions() {
            @Override
            public void stage(String path) {
                send.accept(GitLogic.paths("stage", path));
            }

            @Override
            public void unstage(String path) {
                send.accept(GitLogic.paths("unstage", path));
            }

            @Override
            public void all(String action) {
                send.accept(GitLogic.simple(action));
            }
        };
    }

    private final Activity host;
    private final Palette p;
    private final GitDiffs diffs;
    private final String base;
    private final Runnable redraw;
    private final Actions actions;
    private final boolean busy;

    GitChanges(Activity host, Palette p, GitDiffs diffs, String base, Runnable redraw, Actions actions, boolean busy) {
        this.host = host;
        this.p = p;
        this.diffs = diffs;
        this.base = base;
        this.redraw = redraw;
        this.actions = actions;
        this.busy = busy;
    }

    void top(LinearLayout into, GitLogic.Sections s, boolean filtering) {
        section(into, "Conflicts", s.conflicts, false, "Stage", null, null);
        section(into, "Staged", s.staged, true, "Unstage", filtering ? null : "Unstage all", "unstage-all");
    }

    void rest(LinearLayout into, GitLogic.Sections s, boolean filtering) {
        section(into, "Changes", s.changes, false, "Stage", filtering ? null : "Stage all", "stage-all");
        // one Stage all is enough when the changes list already has it
        section(into, "Untracked", s.untracked, false, "Stage", filtering || !s.changes.isEmpty() ? null : "Stage all", "stage-all");
    }

    private void section(LinearLayout into, String title, List<GitLogic.File> files, boolean staged, String label, String all, String allAction) {
        if (files.isEmpty()) return;
        LinearLayout head = UiKit.row(host);
        head.addView(UiKit.text(host, title + "  " + files.size(), 15, p.text, true), new LinearLayout.LayoutParams(0, -2, 1f));
        if (all != null) {
            Button b = UiKit.button(host, p, all, UiKit.PLAIN, v -> actions.all(allAction));
            b.setEnabled(!busy);
            head.addView(b);
        }
        into.addView(head, UiKit.wide(host, 10));
        for (GitLogic.File f : files) {
            String letter = staged ? f.index : f.untracked ? "?" : f.conflict ? "U" : f.worktree;
            String key = (staged ? "i|" : "w|") + f.path;
            String url = GitLogic.diffPath(base, f.path, staged);
            Runnable act = () -> {
                if (staged) actions.unstage(f.path);
                else actions.stage(f.path);
            };
            Runnable toggle = () -> diffs.toggle(key, url, redraw);
            into.addView(GitFileRow.build(host, p, letter, f.shown(), label, !busy, act, toggle, diffs.isOpen(key) ? diffs.view(p, key) : null), UiKit.wide(host, 2));
        }
    }
}
