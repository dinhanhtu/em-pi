package us.ninosh.empi;

import android.app.Activity;
import android.os.Handler;
import android.os.Looper;
import android.text.Editable;
import android.text.InputType;
import android.text.TextWatcher;
import android.widget.EditText;
import android.widget.LinearLayout;

/** The History tab's fields (web GitLogFilters.tsx): words, a file or folder, a first and last day, and Clear filters. */
final class GitHistoryFilters {
    interface Listener {
        /** After a pause in typing: the filter to read, or null with `problem` saying what is wrong with the days. */
        void changed(GitLogFilter filter, String problem);
    }

    private static final long TYPING_MS = 300;

    final LinearLayout view;
    private final EditText words;
    private final EditText path;
    private final EditText since;
    private final EditText until;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Listener listener;
    private boolean setting;

    GitHistoryFilters(Activity host, Palette p, Listener listener) {
        this.listener = listener;
        view = UiKit.column(host);
        words = UiKit.field(host, p, "Search messages and authors", false);
        path = UiKit.field(host, p, "File or folder, e.g. mobile/git-log.ts", false);
        path.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS | InputType.TYPE_TEXT_VARIATION_URI);
        since = day(host, p, "From 2026-12-01");
        until = day(host, p, "To 2026-12-31");
        view.addView(words, UiKit.wide(host, 0));
        view.addView(path, UiKit.wide(host, 6));
        LinearLayout days = UiKit.row(host);
        LinearLayout.LayoutParams left = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f);
        left.rightMargin = UiKit.dp(host, 6);
        days.addView(since, left);
        days.addView(until, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));
        view.addView(days, UiKit.wide(host, 6));
        view.addView(UiKit.button(host, p, "Clear filters", UiKit.PLAIN, v -> clear()), UiKit.wide(host, 6));
        for (EditText e : new EditText[] {words, path, since, until}) e.addTextChangedListener(watcher());
    }

    GitLogFilter current() {
        return new GitLogFilter(words.getText().toString(), path.getText().toString(), since.getText().toString(), until.getText().toString());
    }

    private void clear() {
        setting = true;
        for (EditText e : new EditText[] {words, path, since, until}) e.setText("");
        setting = false;
        handler.removeCallbacksAndMessages(null);
        fire();
    }

    private EditText day(Activity host, Palette p, String hint) {
        EditText e = UiKit.field(host, p, hint, false);
        e.setInputType(InputType.TYPE_CLASS_DATETIME | InputType.TYPE_DATETIME_VARIATION_DATE);
        e.setMaxEms(10);
        return e;
    }

    private TextWatcher watcher() {
        return new TextWatcher() {
            @Override
            public void beforeTextChanged(CharSequence s, int a, int b, int c) {}

            @Override
            public void onTextChanged(CharSequence s, int a, int b, int c) {}

            @Override
            public void afterTextChanged(Editable s) {
                if (setting) return;
                // wait for a pause in typing before asking git
                handler.removeCallbacksAndMessages(null);
                handler.postDelayed(GitHistoryFilters.this::fire, TYPING_MS);
            }
        };
    }

    private void fire() {
        GitLogFilter f = current();
        String problem = f.problem();
        if (problem != null) listener.changed(null, problem);
        // a day still being typed is neither read nor complained about; the last good filter stays on screen
        else if (f.ready()) listener.changed(f, null);
    }
}
