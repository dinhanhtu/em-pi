package us.ninosh.empi;

import android.app.Activity;
import android.app.AlertDialog;
import android.net.Uri;
import android.widget.Button;

import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/** The pins of the session the transcript shows (web usePins.ts): pin or unpin a message from under it, and the list the Pinned panel reads. */
final class PaneTxPins {
    private final Activity host;
    private final Runnable changed;
    /** The Pin or Unpin button under each message drawn, so unpinning from the panel relabels it. */
    private final Map<String, Button> buttons = new HashMap<>();
    private Palette p;
    private String session = "";
    private String project = "";
    private String title = "";
    private List<PaneTxPin> pins = new ArrayList<>();
    private int run;

    /** `changed` runs on the main thread whenever the list does. */
    PaneTxPins(Activity host, Palette p, Runnable changed) {
        this.host = host;
        this.p = p;
        this.changed = changed;
    }

    void relook(Palette next) {
        p = next;
    }

    List<PaneTxPin> list() {
        return pins;
    }

    /** Another session has other pins; the same one is left as it is. */
    void open(String sessionId) {
        if (sessionId.equals(session)) return;
        session = sessionId;
        pins = new ArrayList<>();
        buttons.clear();
        reload();
    }

    /** What a pin records beside the message, so the Pinned lists of other sessions can name this one. */
    void describe(String projectName, String sessionTitle) {
        project = projectName;
        title = sessionTitle;
    }

    String project() {
        return project;
    }

    void reload() {
        String mine = session;
        int mineRun = ++run;
        Bg.run(host, () -> PaneTxPin.parse(NativeApi.get(host, "/api/pins?session=" + Uri.encode(mine))), (list, err) -> {
            if (err != null || mineRun != run) return;
            pins = list;
            relabel();
            changed.run();
        });
    }

    boolean has(String entryId) {
        for (PaneTxPin pin : pins) if (pin.id.equals(entryId)) return true;
        return false;
    }

    /** The button for a message, or null when it does not start at a place in the file the session could open at. */
    Button button(PaneTxEntry e) {
        if (e.at < 0 || PaneTxEntry.MARKER.equals(e.kind)) return null;
        Button b = UiKit.button(host, p, label(e.id), UiKit.PLAIN, null);
        PaneTxFoot.quiet(host, p, b);
        b.setOnClickListener(v -> toggle(e, b));
        buttons.put(e.id, b);
        return b;
    }

    void unpin(PaneTxPin pin) {
        send(() -> NativeApi.delete(host, "/api/pins?session=" + Uri.encode(session) + "&id=" + Uri.encode(pin.id)), null);
    }

    private void toggle(PaneTxEntry e, Button b) {
        if (has(e.id)) {
            send(() -> NativeApi.delete(host, "/api/pins?session=" + Uri.encode(session) + "&id=" + Uri.encode(e.id)), b);
            return;
        }
        JSONObject body = new JSONObject();
        try {
            body.put("session", session).put("id", e.id).put("at", e.at).put("ts", e.ts).put("kind", e.kind)
                    .put("snippet", PaneReplyFoot.pinSnippet(e.kind, e.tool, e.text));
            if (!project.isEmpty()) body.put("project", project);
            if (!title.isEmpty()) body.put("title", title);
        } catch (JSONException x) {
            throw new IllegalStateException(x);
        }
        send(() -> NativeApi.post(host, "/api/pins", body.toString()), b);
    }

    /** Makes the change, then reads the list again so what shows is what the server holds. */
    private void send(Bg.Work<String> change, Button busy) {
        if (busy != null) busy.setEnabled(false);
        String mine = session;
        Bg.run(host, () -> {
            change.run();
            return PaneTxPin.parse(NativeApi.get(host, "/api/pins?session=" + Uri.encode(mine)));
        }, (list, err) -> {
            if (busy != null) busy.setEnabled(true);
            if (err != null) {
                new AlertDialog.Builder(host).setTitle("Could not change the pin").setMessage(String.valueOf(err.getMessage())).setPositiveButton("OK", null).show();
                return;
            }
            if (!mine.equals(session)) return;
            run++;
            pins = list;
            relabel();
            changed.run();
        });
    }

    private void relabel() {
        for (Map.Entry<String, Button> b : buttons.entrySet()) b.getValue().setText(label(b.getKey()));
    }

    private String label(String entryId) {
        return has(entryId) ? "Unpin" : "Pin";
    }
}
