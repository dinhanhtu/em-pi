package us.ninosh.empi;

import android.app.Activity;
import android.widget.LinearLayout;
import android.widget.TextView;

/** The notes a routine card carries under its title (web RoutineRuns.tsx): what it is doing, the stop's answer, a run that did nothing, a failure streak, a routine em no longer lists. */
final class RoutineNotes {
    static final String GONE = "em lists no routine by this name, so no check advances it: its file was removed, or it lives in a project folder that is not under Project folders (add the folder back there).";

    private RoutineNotes() {}

    static void line(Activity host, LinearLayout b, String text, int color) {
        if (text == null || text.isEmpty()) return;
        TextView t = UiKit.text(host, text, 13, color, false);
        t.setTextIsSelectable(true);
        b.addView(t, UiKit.wide(host, 3));
    }

    /** {@code stop} is em's answer to a stop, kept while the run's status has not changed: a stop that only asked the tick can take a while to land. */
    static void add(Activity host, Palette p, LinearLayout b, RoutineCards.Card c, String[] stop) {
        if (c.live != null) line(host, b, c.live, c.liveTone.equals("stuck") ? p.bad : c.slow ? p.warn : c.liveTone.equals("live") ? p.accent : p.muted);
        if (stop != null && stop[1].equals(c.status)) line(host, b, stop[0], p.muted);
        line(host, b, c.skipped, p.muted);
        line(host, b, c.streak, p.muted);
    }

    /** em's note on a stop, as the web words it. */
    static String stopNote(String note) {
        if (note.contains("stopping run")) return "Stop sent: em asked the check working on this run to kill its step. This line clears when the run ends; if it stays, em is not answering the stop.";
        if (note.contains("stopped run")) return "Stopped: em closed the run.";
        return note;
    }

    /** The note to keep for a routine's stop answer, with the status it was given at; empty when em sent no note. */
    static java.util.Map<String, String[]> stopEntry(String value, String name, java.util.List<RoutineCards.Card> cards) {
        java.util.Map<String, String[]> out = new java.util.HashMap<>();
        try {
            String note = new org.json.JSONObject(value).optString("note", "");
            String status = "";
            for (RoutineCards.Card c : cards) if (c.name.equals(name)) status = c.status;
            if (!note.isEmpty()) out.put(name, new String[] {stopNote(note), status});
        } catch (org.json.JSONException ignored) {
            // an answer without a note leaves the card as it was
        }
        return out;
    }
}
