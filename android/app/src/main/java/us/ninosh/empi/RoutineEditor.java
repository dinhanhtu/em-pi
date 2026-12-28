package us.ninosh.empi;

import android.app.Activity;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.io.IOException;

/** A routine's file, opened for changing: in words, by the schedule form or as text; then Check, Save, Save and retry or Remove (web RoutineEditor). */
final class RoutineEditor {
    private static final long ASK_MS = 4_000;

    private final Activity host;
    private final Palette p;
    private final String file;
    private final Runnable onClose;
    private final Runnable onSaved;
    private final Runnable onRetry;
    private final LinearLayout root;
    private final RoutineRawText raw;
    private final RoutineAsk ask;
    private final RoutineScheduleFields fields;
    private final TextView error;
    private final TextView summary;
    private final Button check;
    private final Button save;
    private final Button retry;
    private final Button remove;
    private String saved = "";
    private boolean loaded;
    private boolean busy;
    private boolean removing;

    RoutineEditor(Activity host, Palette p, String file, String hint, Runnable onRetry, Runnable onSaved, Runnable onClose) {
        this.host = host;
        this.p = p;
        this.file = file;
        this.onRetry = onRetry;
        this.onSaved = onSaved;
        this.onClose = onClose;
        root = UiKit.column(host);
        raw = new RoutineRawText(host, p, 12, () -> changed());
        ask = new RoutineAsk(host, p, "Change it in your own words", "e.g. also run on Fridays, and ask me before it deploys", hint, raw::text, () -> null, () -> null, (yaml, note) -> {
            raw.set(yaml);
            changed();
        });
        fields = new RoutineScheduleFields(host, p, raw::text, y -> {
            raw.set(y);
            refresh();
        });
        error = UiKit.text(host, "", 13, p.bad, false);
        summary = UiKit.text(host, "", 13, p.ok, false);
        error.setVisibility(View.GONE);
        summary.setVisibility(View.GONE);
        check = UiKit.button(host, p, "Check", UiKit.PLAIN, v -> check());
        save = UiKit.button(host, p, "Save", UiKit.PRIMARY, v -> save(null));
        retry = UiKit.button(host, p, RoutineEditText.saveRetryLabel(false), UiKit.PRIMARY, v -> save(onRetry));
        remove = UiKit.button(host, p, "Remove", UiKit.DANGER, v -> remove());
        root.addView(UiKit.text(host, "Loading\u2026", 13, p.muted, false));
        RoutineFileOps.load(host, file, (yaml, e) -> {
            root.removeAllViews();
            if (e != null) {
                fail(e);
                root.addView(error, UiKit.wide(host, 4));
                root.addView(UiKit.button(host, p, "Close", UiKit.PLAIN, v -> close()), UiKit.wide(host, 6));
                return;
            }
            saved = yaml;
            loaded = true;
            raw.set(yaml);
            build();
        });
    }

    View view() {
        return root;
    }

    private void close() {
        ask.stop();
        onClose.run();
    }

    /** The text changed by typing or by an agent: the verdict on it is stale and the form reads it again. */
    private void changed() {
        summary.setVisibility(View.GONE);
        refresh();
        fields.reload();
    }

    private void build() {
        root.addView(UiKit.text(host, "Edit " + file.replaceFirst("^.*/", ""), 15, p.text, true), UiKit.wide(host, 4));
        root.addView(ask.view(), UiKit.wide(host, 6));
        root.addView(fields.view(), UiKit.wide(host, 6));
        root.addView(raw.view(), UiKit.wide(host, 6));
        root.addView(error, UiKit.wide(host, 6));
        root.addView(summary, UiKit.wide(host, 6));
        root.addView(UiKit.bar(host, check, save, onRetry == null ? null : retry), UiKit.wide(host, 6));
        root.addView(UiKit.bar(host, UiKit.button(host, p, "Close", UiKit.PLAIN, v -> close()), remove), UiKit.wide(host, 2));
        refresh();
    }

    private boolean unchanged() {
        return raw.text().equals(saved);
    }

    private void refresh() {
        if (!loaded) return;
        check.setEnabled(!busy);
        save.setEnabled(!busy && !unchanged());
        save.setText(busy ? "Checking\u2026" : unchanged() ? "Saved" : "Save");
        retry.setText(RoutineEditText.saveRetryLabel(!unchanged()));
        retry.setEnabled(!busy);
        remove.setEnabled(!busy);
        remove.setText(removing ? "Remove it?" : "Remove");
    }

    private void fail(IOException e) {
        error.setText(e.getMessage() == null ? "Could not reach the dashboard" : e.getMessage());
        error.setVisibility(View.VISIBLE);
    }

    private void check() {
        String yaml = raw.text();
        busy = true;
        error.setVisibility(View.GONE);
        refresh();
        RoutineFileOps.check(host, file, yaml, (s, e) -> {
            busy = false;
            if (e != null) fail(e); else show(s.isEmpty() ? "em accepts it." : s);
            refresh();
        });
    }

    private void show(String line) {
        summary.setText(line);
        summary.setVisibility(View.VISIBLE);
    }

    /** Saves a changed text (em checks it first), then runs `then` and shuts the editor. */
    private void save(Runnable then) {
        if (unchanged()) {
            if (then != null) finish(then);
            return;
        }
        String yaml = raw.text();
        busy = true;
        error.setVisibility(View.GONE);
        refresh();
        RoutineFileOps.save(host, file, yaml, (res, e) -> {
            if (e != null) {
                refused(e);
                return;
            }
            busy = false;
            saved = yaml;
            show("Saved.");
            refresh();
            onSaved.run();
            if (then != null) finish(then);
        });
    }

    private void finish(Runnable then) {
        close();
        then.run();
    }

    private void refused(IOException e) {
        busy = false;
        removing = false;
        fail(e);
        refresh();
    }

    /** The first tap asks and a second within 4 s deletes the file. */
    private void remove() {
        if (!removing) {
            removing = true;
            refresh();
            remove.postDelayed(() -> {
                removing = false;
                refresh();
            }, ASK_MS);
            return;
        }
        busy = true;
        refresh();
        RoutineFileOps.delete(host, file, (res, e) -> {
            if (e != null) {
                refused(e);
                return;
            }
            onSaved.run();
            close();
        });
    }
}
