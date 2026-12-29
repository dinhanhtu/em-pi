package us.ninosh.empi;

import android.app.Activity;
import android.net.Uri;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

/**
 * A ghost with a server-side tail (web listThenShell, commitSubjects): the lines kept on this phone first, then, when none
 * continues the text, the newest one of the server's list `key` at `route` that does (the shell box's zsh history, a repository's
 * commit subjects). The server is asked after a short pause in typing, not per letter.
 */
final class PaneKeysHistory {
    private static final long PAUSE_MS = 150;

    private final Activity host;
    private final ComposeField field;
    private final String route;
    private final String key;
    private List<String> local = new ArrayList<>();
    private String extra;
    private String asked = "";
    private final Runnable ask = this::fetch;

    /** `route` answers `?prefix=&limit=` with a JSON object whose array `key` holds the matches, newest first. */
    PaneKeysHistory(Activity host, ComposeField field, String route, String key) {
        this.host = host;
        this.field = field;
        this.route = route;
        this.key = key;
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

    /** The newest match of the server's answer, or null when it has none. */
    static String first(String answer, String key) throws JSONException {
        JSONArray all = new JSONObject(answer).getJSONArray(key);
        return all.length() == 0 ? null : all.getString(0);
    }

    private void fetch() {
        String line = asked;
        String path = route + "?prefix=" + Uri.encode(line) + "&limit=1";
        Bg.run(host, () -> first(NativeApi.get(host, path), key), (command, error) -> {
            // A history that cannot be read is no ghost; typing is unaffected.
            if (error != null || command == null || !line.equals(asked) || !command.startsWith(line)) return;
            extra = command;
            publish();
        });
    }
}
