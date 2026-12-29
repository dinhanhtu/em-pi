package us.ninosh.empi;

import android.app.Activity;
import android.view.View;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.json.JSONObject;

import java.util.function.BiConsumer;
import java.util.function.Supplier;

/** "Change it in your own words": an agent writes or changes the routine from plain words and saves nothing (web AskAgent). */
final class RoutineAsk {
    private static final String MODEL_KEY = "em-pi.routine-model";
    private static final long POLL_MS = 2_000;

    private final Activity host;
    private final Supplier<String> current;
    private final Supplier<String> name;
    private final Supplier<String> project;
    /** Gets the written text and a line saying how it went. */
    private final BiConsumer<String, String> written;
    private final LinearLayout root;
    private final EditText words;
    private final EditText model;
    private final Button go;
    private final TextView error;
    private final TextView note;
    private boolean working;
    private boolean stopped;
    private int seconds;

    RoutineAsk(Activity host, Palette p, String label, String placeholder, String initial, Supplier<String> current, Supplier<String> name, Supplier<String> project, BiConsumer<String, String> written) {
        this.host = host;
        this.current = current;
        this.name = name;
        this.project = project;
        this.written = written;
        root = UiKit.column(host);
        root.addView(UiKit.text(host, label, 13, p.muted, true), UiKit.wide(host, 6));
        words = UiKit.field(host, p, placeholder, true);
        words.setMinLines(3);
        words.setText(initial == null ? "" : initial);
        root.addView(words, UiKit.wide(host, 4));
        root.addView(ComposeCheckView.under(host, p, words), UiKit.wide(host, 0));
        root.addView(UiKit.text(host, "Model that writes it (optional)", 13, p.muted, false), UiKit.wide(host, 6));
        model = UiKit.field(host, p, "omp's own default", false);
        model.setSingleLine(true);
        model.setInputType(android.text.InputType.TYPE_CLASS_TEXT | android.text.InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS);
        model.setText(PaneListPrefs.text(host, MODEL_KEY, ""));
        root.addView(model, UiKit.wide(host, 4));
        go = UiKit.button(host, p, "Write it for me", UiKit.PRIMARY, v -> start());
        root.addView(go, UiKit.wide(host, 6));
        error = UiKit.text(host, "", 13, p.bad, false);
        error.setVisibility(View.GONE);
        root.addView(error, UiKit.wide(host, 4));
        note = UiKit.text(host, "", 13, p.muted, false);
        note.setVisibility(View.GONE);
        root.addView(note, UiKit.wide(host, 4));
    }

    View view() {
        return root;
    }

    /** The routine is closed or saved: a draft still being written is no longer waited for. */
    void stop() {
        stopped = true;
    }

    private void fail(String message) {
        working = false;
        go.setEnabled(true);
        go.setText("Write it for me");
        error.setText(message);
        error.setVisibility(View.VISIBLE);
    }

    private void start() {
        String ask = words.getText().toString().trim();
        if (working || ask.isEmpty()) return;
        working = true;
        seconds = 0;
        error.setVisibility(View.GONE);
        note.setVisibility(View.GONE);
        go.setEnabled(false);
        go.setText("Writing\u2026 0 s");
        String m = model.getText().toString().trim();
        PaneListPrefs.setText(host, MODEL_KEY, m);
        StringBuilder body = new StringBuilder("{\"instruction\":").append(JSONObject.quote(ask));
        String yaml = current.get();
        if (yaml != null && !yaml.trim().isEmpty()) body.append(",\"yaml\":").append(JSONObject.quote(yaml));
        if (name.get() != null) body.append(",\"name\":").append(JSONObject.quote(name.get()));
        if (project.get() != null) body.append(",\"project\":").append(JSONObject.quote(project.get()));
        if (!m.isEmpty()) body.append(",\"model\":").append(JSONObject.quote(m));
        body.append('}');
        Bg.run(host, () -> new JSONObject(NativeApi.post(host, "/api/routines/draft", body.toString())).optString("id"), (id, e) -> {
            if (e != null || id == null || id.isEmpty()) {
                fail(e == null || e.getMessage() == null ? "Could not reach the dashboard" : e.getMessage());
                return;
            }
            tick(id);
        });
    }

    private void tick(String id) {
        root.postDelayed(() -> {
            if (stopped) return;
            seconds += (int) (POLL_MS / 1000);
            go.setText("Writing\u2026 " + seconds + " s");
            Bg.run(host, () -> new JSONObject(NativeApi.get(host, "/api/routines/draft/" + id)), (d, e) -> {
                if (stopped) return;
                if (e != null) {
                    fail(e.getMessage() == null ? "Could not reach the dashboard" : e.getMessage());
                } else if ("working".equals(d.optString("state"))) {
                    tick(id);
                } else {
                    finish(d);
                }
            });
        }, POLL_MS);
    }

    private void finish(JSONObject d) {
        String yaml = d.optString("yaml");
        if ("failed".equals(d.optString("state")) || yaml.isEmpty()) {
            fail(d.optString("error", "").isEmpty() ? "No answer." : d.optString("error"));
            return;
        }
        working = false;
        go.setEnabled(true);
        go.setText("Write it for me");
        String problem = d.optString("problem");
        String line = problem.isEmpty() ? "Written. Read it below, then Check and save." : "Written, but em does not accept it yet: " + problem + " Fix it below.";
        note.setText(line);
        note.setVisibility(View.VISIBLE);
        written.accept(yaml, line);
    }
}
