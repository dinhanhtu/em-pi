package us.ninosh.empi;

import android.app.Activity;
import android.net.Uri;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.IOException;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Consumer;

/**
 * The steward's proposals, one card each (web/src/ui/StewardCards.tsx, StewardSends.tsx, StewardOpens.tsx): a message for an agent is
 * typed into its pane only when Send is tapped; a project with no agent gets omp only when Open is tapped. A new report starts with none dismissed.
 */
final class StewardCards {
    final LinearLayout view;
    private final Activity host;
    private final Palette p;
    private final Consumer<String> openPane;
    private final Set<String> gone = new HashSet<>();
    private final Map<String, String> sendNote = new HashMap<>(); // "sent", or why it was not
    private final Map<String, String> openNote = new HashMap<>();
    private StewardJob.Report report = StewardJob.Report.NONE;
    private String busy;

    StewardCards(Activity host, Palette p, Consumer<String> openPane) {
        this.host = host;
        this.p = p;
        this.openPane = openPane;
        view = UiKit.column(host);
    }

    void show(StewardJob.Report r) {
        if (r != report) {
            gone.clear();
            sendNote.clear();
            openNote.clear();
        }
        report = r;
        draw();
    }

    private void draw() {
        view.removeAllViews();
        List<String> left = StewardLogic.cardsLeft(report.sends, report.opens, gone);
        for (StewardJob.Send s : report.sends) if (!gone.contains(StewardLogic.sendKey(s.paneId))) view.addView(send(s));
        for (String name : report.opens) if (!gone.contains(StewardLogic.openKey(name))) view.addView(open(name));
        if (left.size() > 1) {
            Button all = UiKit.button(host, p, "Dismiss all", UiKit.PLAIN, v -> {
                gone.addAll(left);
                draw();
            });
            view.addView(all, UiKit.wide(host, 8));
        }
    }

    private View send(StewardJob.Send s) {
        String note = sendNote.get(s.paneId);
        if ("sent".equals(note)) return StewardCardBox.build(host, p, "Tell " + s.name, s.text, "Sent to " + s.name + ".", StewardCardBox.NOTE_OK, null, false, null, null);
        boolean mine = s.paneId.equals(busy);
        return StewardCardBox.build(host, p, "Tell " + s.name, s.text, note, StewardCardBox.NOTE_BAD, mine ? "Sending\u2026" : "Send", busy == null, () -> sendNow(s), () -> dismiss(StewardLogic.sendKey(s.paneId)));
    }

    private void sendNow(StewardJob.Send s) {
        busy = s.paneId;
        draw();
        Bg.run(host, () -> NativeApi.post(host, "/api/panes/" + Uri.encode(s.paneId) + "/reply", new JSONObject().put("text", s.text).toString()), (v, e) -> {
            busy = null;
            sendNote.put(s.paneId, e == null ? "sent" : e.getMessage());
            draw();
        });
    }

    private View open(String name) {
        boolean mine = name.equals(busy);
        return StewardCardBox.build(host, p, "No agent is open in " + name, "Open it and start omp there.", openNote.get(name), StewardCardBox.NOTE_BAD, mine ? "Opening\u2026" : "Open " + name, busy == null, () -> openNow(name), () -> dismiss(StewardLogic.openKey(name)));
    }

    private void openNow(String name) {
        busy = name;
        openNote.put(name, "");
        draw();
        Bg.run(host, () -> new JSONObject(NativeApi.post(host, "/api/projects/open", new JSONObject().put("name", name).put("agent", "omp").toString())).getString("paneId"), (id, e) -> {
            if (id != null) {
                busy = null;
                draw();
                openPane.accept(id);
            } else if (mayStillRun(e)) {
                recheck(name);
            } else {
                fail(name, openFailNote(e.getMessage()));
            }
        });
    }

    /** No answer at all, or a proxy timeout (502-504): the server may still be finishing what was asked. */
    private static boolean mayStillRun(IOException e) {
        if (!(e instanceof NativeApi.Refusal)) return true;
        int status = ((NativeApi.Refusal) e).status;
        return status >= 502 && status <= 504;
    }

    private static String openFailNote(String error) {
        return error.startsWith("tmux could not open it") ? "The workstation's terminal would not open a window. Try again in a moment, or open the project at the computer." : error;
    }

    /** The reply may have been lost after the window opened: watch the live count before saying it failed, or a retry opens a second one. */
    private void recheck(String name) {
        Bg.run(host, () -> {
            boolean reached = false;
            for (int i = 0; i < 5; i++) {
                Thread.sleep(1200);
                try {
                    JSONArray ps = new JSONObject(NativeApi.get(host, "/api/projects")).getJSONArray("projects");
                    reached = true;
                    for (int k = 0; k < ps.length(); k++) if (name.equals(ps.getJSONObject(k).optString("name")) && ps.getJSONObject(k).optInt("open", 0) > 0) return Boolean.TRUE;
                } catch (IOException e) {
                    // a miss: try again
                }
            }
            return reached ? Boolean.FALSE : null;
        }, (opened, e) -> {
            if (opened == null) fail(name, "The dashboard can't be reached. Try again in a moment.");
            else fail(name, opened ? "It opened on the workstation \u2014 it is in Panes now." : "It did not open. Try again.");
        });
    }

    private void fail(String name, String note) {
        busy = null;
        openNote.put(name, note);
        draw();
    }

    private void dismiss(String key) {
        gone.add(key);
        draw();
    }
}
