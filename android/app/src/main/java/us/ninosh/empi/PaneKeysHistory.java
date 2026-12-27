package us.ninosh.empi;

import android.app.Activity;
import android.net.Uri;

import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

/**
 * The ghost of the shell box (web listThenShell): the commands run from this app first, then, when none continues the line, the
 * newest command of the host's zsh history that does. The history is asked for after a short pause in typing, not per letter.
 */
final class PaneKeysHistory {
    private static final long PAUSE_MS = 150;

    private final Activity host;
    private final ComposeField field;
    private List<String> local = new ArrayList<>();
    private String extra;
    private String asked = "";
    private final Runnable ask = this::fetch;

    PaneKeysHistory(Activity host, ComposeField field) {
        this.host = host;
        this.field = field;
    }

    /** The commands run from this app, newest first. */
    void local(List<String> commands) {
        local = commands;
        publish();
    }

    /** The box now holds `text`: a history match for an older text no longer fits. */
    void typed(String text) {
        field.removeCallbacks(ask);
        if (extra != null && !extra.startsWith(text)) {
            extra = null;
            publish();
        }
        asked = text;
        if (!text.trim().isEmpty()) field.postDelayed(ask, PAUSE_MS);
    }

    private void publish() {
        List<String> all = new ArrayList<>(local);
        if (extra != null) all.add(extra);
        field.recent(all);
    }

    private void fetch() {
        String line = asked;
        String path = "/api/console/history?prefix=" + Uri.encode(line) + "&limit=1";
        Bg.run(host, () -> {
            JSONObject json = new JSONObject(NativeApi.get(host, path));
            return json.getJSONArray("commands").optString(0, null);
        }, (command, error) -> {
            // A history that cannot be read is no ghost; typing is unaffected.
            if (error != null || command == null || !line.equals(asked) || !command.startsWith(line)) return;
            extra = command;
            publish();
        });
    }
}
