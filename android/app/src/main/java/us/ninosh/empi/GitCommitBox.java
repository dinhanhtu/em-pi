package us.ninosh.empi;

import android.app.Activity;
import android.text.Editable;
import android.text.TextWatcher;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;

import java.util.Collections;

/**
 * The message for what is staged (web GitCommit.tsx). It stays on the screen between polls and its draft is kept on this
 * device until the commit goes through, so switching tabs or leaving the screen never loses it.
 */
final class GitCommitBox {
    interface Host {
        void commit(String message);
    }

    final LinearLayout view;
    private final ComposeField message;
    private final Button send;
    private final Activity host;
    private final String key;
    private int staged;
    private boolean busy;

    GitCommitBox(Activity host, Palette p, String key, String base, Host h) {
        this.host = host;
        this.key = key;
        view = UiKit.column(host);
        GhostBox ghost = new GhostBox(host, p, "Commit message", true).checked();
        message = ghost.field();
        message.setMinLines(3);
        // the repository's own subjects are the best suggestion for its next message; sent messages would not fit
        PaneKeysHistory subjects = new PaneKeysHistory(host, message, base + "/subjects", "subjects");
        subjects.local(Collections.emptyList());
        message.setText(PaneListPrefs.text(host, key, ""));
        message.addTextChangedListener(new TextWatcher() {
            @Override
            public void beforeTextChanged(CharSequence s, int a, int b, int c) {}

            @Override
            public void onTextChanged(CharSequence s, int a, int b, int c) {}

            @Override
            public void afterTextChanged(Editable s) {
                PaneListPrefs.setText(host, key, s.toString());
                subjects.typed(s.toString());
                refresh();
            }
        });
        view.addView(ghost.view(), UiKit.wide(host, 0));
        send = UiKit.button(host, p, "Commit", UiKit.PRIMARY, v -> h.commit(message.getText().toString()));
        view.addView(send, UiKit.wide(host, 6));
        view.setVisibility(View.GONE);
    }

    /** Shown only while something is staged and the file list is not narrowed by a filter. */
    void update(int stagedFiles, boolean working, boolean show) {
        staged = stagedFiles;
        busy = working;
        view.setVisibility(show && stagedFiles > 0 ? View.VISIBLE : View.GONE);
        refresh();
    }

    private void refresh() {
        boolean ready = staged > 0 && !busy && !message.getText().toString().trim().isEmpty();
        send.setEnabled(ready);
        send.setText(busy ? "Working\u2026" : "Commit " + staged + (staged == 1 ? " file" : " files"));
    }

    /** The commit went through: the draft is done with. */
    void sent() {
        message.setText("");
        PaneListPrefs.setText(host, key, "");
    }
}
