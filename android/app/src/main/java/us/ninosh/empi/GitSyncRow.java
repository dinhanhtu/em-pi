package us.ninosh.empi;

import android.app.Activity;
import android.app.AlertDialog;
import android.widget.Button;
import android.widget.LinearLayout;

import java.util.function.Supplier;

/** Fetch, Pull and Push with the counts the branch is ahead or behind, and the Branches toggle. Pull and Push ask first. */
final class GitSyncRow {
    interface Host {
        void send(String body);

        void toggleBranches();
    }

    final LinearLayout view;
    private final Button pull;
    private final Button push;

    GitSyncRow(Activity host, Palette p, Supplier<GitLogic.Repo> repo, Host h) {
        pull = UiKit.button(host, p, "Pull", UiKit.PLAIN, v -> {
            GitLogic.Repo r = repo.get();
            confirm(host, "Pull " + (r.upstream == null ? "the upstream" : r.upstream) + " into " + r.branch + "? An agent working in this project will see its files change.", "Pull", () -> h.send(GitLogic.simple("pull")));
        });
        push = UiKit.button(host, p, "Push", UiKit.PLAIN, v -> {
            GitLogic.Repo r = repo.get();
            confirm(host, "Push " + r.branch + " to " + (r.upstream == null ? "origin" : r.upstream) + "?", "Push", () -> h.send(GitLogic.simple("push")));
        });
        view = UiKit.bar(host, UiKit.button(host, p, "Fetch", UiKit.PLAIN, v -> h.send(GitLogic.simple("fetch"))), pull, push,
            UiKit.button(host, p, "Branches", UiKit.PLAIN, v -> h.toggleBranches()));
    }

    /** Pull and Push need a branch to be on: neither works from a detached head or an empty repository. */
    void update(GitLogic.Repo r, boolean busy) {
        pull.setText(r.behind > 0 ? "Pull \u2193" + r.behind : "Pull");
        push.setText(r.ahead > 0 ? "Push \u2191" + r.ahead : "Push");
        pull.setEnabled(!busy && r.branch != null);
        push.setEnabled(!busy && r.branch != null);
    }

    static void confirm(Activity host, String question, String yes, Runnable go) {
        new AlertDialog.Builder(host).setMessage(question).setPositiveButton(yes, (d, w) -> go.run()).setNegativeButton("Cancel", null).show();
    }
}
