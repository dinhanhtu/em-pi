package us.ninosh.empi;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.List;
import java.util.Locale;
import java.util.TimeZone;

/** The pure side of the Gemini inbox screen: the notes as the server sends them, split into what Gemini has not read and what it has. */
final class GeminiNotesLogic {
    private static final String AUTOMATIC = "(automatic) ";

    private GeminiNotesLogic() {}

    static final class Note {
        final String id;
        final long at;
        final String paneId;
        final String project;
        /** Written by the connector's watcher, not by an agent through `em report`. */
        final boolean automatic;
        final String title;
        final String body;
        final boolean read;
        /** When Gemini read it, in ms; 0 for a waiting note or when the server did not say. */
        final long readAt;

        Note(String id, long at, String paneId, String project, String text, boolean read, long readAt) {
            this.id = id;
            this.at = at;
            this.readAt = readAt;
            this.paneId = paneId;
            this.project = project;
            this.read = read;
            automatic = text.startsWith(AUTOMATIC);
            String plain = (automatic ? text.substring(AUTOMATIC.length()) : text).trim();
            int nl = plain.indexOf('\n');
            title = nl < 0 ? plain : plain.substring(0, nl).trim();
            body = nl < 0 ? "" : plain.substring(nl + 1).trim();
        }
    }

    static List<Note> parse(String json) throws JSONException {
        JSONArray rows = new JSONObject(json).getJSONArray("notes");
        List<Note> out = new ArrayList<>();
        for (int i = 0; i < rows.length(); i++) {
            JSONObject o = rows.getJSONObject(i);
            out.add(new Note(o.getString("id"), o.optLong("at"), o.isNull("paneId") ? null : o.optString("paneId"), o.isNull("project") ? null : o.optString("project"), o.optString("text"), o.optBoolean("read"), o.optLong("readAt")));
        }
        return out;
    }

    /** How many notes wait for Gemini, from the light `?count=1` answer or the full one; -1 when the answer is not understood. */
    static int waiting(String json) {
        try {
            return Math.max(0, new JSONObject(json).getInt("unread"));
        } catch (JSONException bad) {
            return -1;
        }
    }

    /** The pane list's chip: "Gemini", or "Gemini \u00b7 3" while notes wait. */
    static String chipLabel(int waiting) {
        return waiting <= 0 ? "Gemini" : "Gemini \u00b7 " + (waiting > 99 ? "99+" : String.valueOf(waiting));
    }

    /** The body that names one read note for the server (to bring it back to waiting, or to delete it); the id is the one the server gave it ("read/..."). */
    static String idBody(String id) {
        return "{\"id\":" + JSONObject.quote(id) + "}";
    }

    /** The id that undoes a delete, from the server's answer; null when the answer has none (nothing was removed, or it was not a delete). */
    static String undoId(String json) {
        try {
            JSONObject o = new JSONObject(json);
            return o.has("undo") && !o.isNull("undo") ? o.getString("undo") : null;
        } catch (JSONException bad) {
            return null;
        }
    }

    /** How many notes a delete took out: the batch answer says, a single delete is one. */
    static int removed(String json) {
        try {
            return Math.max(1, new JSONObject(json).optInt("removed", 1));
        } catch (JSONException bad) {
            return 1;
        }
    }

    static String deletedLabel(int count) {
        return count == 1 ? "Deleted 1 note" : "Deleted " + count + " notes";
    }

    static String undoBody(String undo) {
        return "{\"undo\":" + JSONObject.quote(undo) + "}";
    }

    /** The body that names the notes on screen, to delete them together. */
    static String idsBody(List<Note> notes) {
        JSONArray ids = new JSONArray();
        for (Note n : notes) ids.put(n.id);
        return "{\"ids\":" + ids + "}";
    }

    /** The notes on one side of Gemini's reading, in the order the server gave them (newest first). */
    static List<Note> side(List<Note> all, boolean read) {
        List<Note> out = new ArrayList<>();
        for (Note n : all) if (n.read == read) out.add(n);
        return out;
    }

    /**
     * What sits beside the sort button: the note count and, when notes are timed, the earliest and the latest of them with how long
     * ago, each as a label the screen can make a jump to that note ("oldest 2h", "newest read 5m"). One timed note has only an oldest.
     */
    static final class Total {
        final String count;
        final Note oldest;
        final String oldestLabel;
        final Note newest;
        final String newestLabel;

        Total(String count, Note oldest, String oldestLabel, Note newest, String newestLabel) {
            this.count = count;
            this.oldest = oldest;
            this.oldestLabel = oldestLabel;
            this.newest = newest;
            this.newestLabel = newestLabel;
        }

        /** The same words in one line: "3 notes \u00b7 oldest 2h \u00b7 newest 5m". */
        String text() {
            return count + (oldest == null ? "" : " \u00b7 " + oldestLabel) + (newest == null ? "" : " \u00b7 " + newestLabel);
        }
    }

    /** The Waiting tab's total: ages by when each note was written ("<1m" under a minute). */
    static Total waitingTotal(List<Note> waiting, long now) {
        return total(waiting, false, now);
    }

    /**
     * The Read tab's total: ages by when Gemini read each note. A note with no read time (an older server) is counted but not timed;
     * none timed gives the plain count.
     */
    static Total readTotal(List<Note> seen, long now) {
        return total(seen, true, now);
    }

    private static Total total(List<Note> notes, boolean byRead, long now) {
        String count = notes.size() == 1 ? "1 note" : notes.size() + " notes";
        Note lo = null;
        Note hi = null;
        int timed = 0;
        for (Note n : notes) {
            if (byRead && n.readAt <= 0) continue;
            if (lo == null || when(n, byRead) < when(lo, byRead)) lo = n;
            if (hi == null || when(n, byRead) >= when(hi, byRead)) hi = n; // on a tie the later one, so a tie still gives two notes
            timed++;
        }
        if (lo == null) return new Total(count, null, null, null, null);
        String word = byRead ? " read " : " ";
        String oldest = "oldest" + word + waited(when(lo, byRead), now);
        if (timed == 1) return new Total(count, lo, oldest, null, null);
        return new Total(count, lo, oldest, hi, "newest" + word + waited(when(hi, byRead), now));
    }

    /**
     * The tab pill's label: "Waiting \u00b7 3 \u00b7 2d\u20135m", the name, the note count and how long ago the oldest and the newest note were
     * written (or, for the Read tab, read), oldest first. When both read the same ("5m") it shows one. A tab with no notes, or none with a
     * read time, shows no age.
     */
    static String pillLabel(String name, List<Note> notes, boolean byRead, long now) {
        long oldest = 0;
        long newest = 0;
        for (Note n : notes) {
            long t = when(n, byRead);
            if (t <= 0) continue;
            oldest = oldest == 0 ? t : Math.min(oldest, t);
            newest = Math.max(newest, t);
        }
        String label = name + " \u00b7 " + notes.size();
        if (newest <= 0) return label;
        String from = waited(oldest, now);
        String to = waited(newest, now);
        return label + " \u00b7 " + (from.equals(to) ? to : from + "\u2013" + to);
    }

    /**
     * How long ago the newest of these notes was written (or read, with `byRead`), as "5m"; null when none has that time. The sort buttons
     * append it to their text.
     */
    static String newestAge(List<Note> notes, boolean byRead, long now) {
        long newest = 0;
        for (Note n : notes) newest = Math.max(newest, when(n, byRead));
        return newest <= 0 ? null : waited(newest, now);
    }

    private static long when(Note n, boolean byRead) {
        return byRead ? n.readAt : n.at;
    }

    private static String waited(long at, long now) {
        String t = PaneOrder.timeAgo(at, now);
        return t.equals("now") ? "<1m" : t;
    }

    /** Waiting notes, the one that has waited longest (written earliest) first; notes written at the same time keep the order they came in. */
    static List<Note> longestWaitingFirst(List<Note> notes) {
        List<Note> out = new ArrayList<>(notes);
        out.sort((a, b) -> Long.compare(a.at, b.at)); // List.sort is stable
        return out;
    }

    /** Read notes, the one Gemini read last first; one with no read time (an older server) goes after them, in the order it came. */
    static List<Note> byReadTime(List<Note> notes) {
        List<Note> out = new ArrayList<>(notes);
        out.sort((a, b) -> Long.compare(b.readAt, a.readAt)); // List.sort is stable
        return out;
    }

    /**
     * "Read 12:40" for a note Gemini read today; "Read Tue 12:40" within the six days before, "Read 21 Dec 12:40" before that.
     * Null for a waiting note or one with no read time.
     */
    static String readStamp(Note n, long now, TimeZone zone, Locale locale) {
        if (!n.read || n.readAt <= 0) return null;
        Calendar at = Calendar.getInstance(zone, locale);
        at.setTimeInMillis(n.readAt);
        Calendar today = Calendar.getInstance(zone, locale);
        today.setTimeInMillis(now);
        today.set(Calendar.HOUR_OF_DAY, 0);
        today.set(Calendar.MINUTE, 0);
        today.set(Calendar.SECOND, 0);
        today.set(Calendar.MILLISECOND, 0);
        long daysBack = (today.getTimeInMillis() - n.readAt + 24L * 3600 * 1000 - 1) / (24L * 3600 * 1000);
        String pattern = n.readAt >= today.getTimeInMillis() ? "HH:mm" : daysBack <= 6 ? "EEE HH:mm" : "d MMM HH:mm";
        SimpleDateFormat f = new SimpleDateFormat(pattern, locale);
        f.setTimeZone(zone);
        return "Read " + f.format(at.getTime());
    }

    /**
     * "em-pi \u00b7 waiting 5m" for a note Gemini has not read yet ("just arrived" under a minute): where it came from and how long it
     * has waited. A read note says "em-pi \u00b7 5h ago \u00b7 read 2h ago" instead.
     */
    static String sub(Note n, long now) {
        String where = n.project == null ? "no project" : n.project;
        if (!n.read) {
            String t = PaneOrder.timeAgo(n.at, now);
            return where + " \u00b7 " + (t.equals("now") ? "just arrived" : "waiting " + t);
        }
        String s = where + " \u00b7 " + StatsLogic.agoLabel(n.at, now);
        return n.readAt > 0 ? s + " \u00b7 read " + StatsLogic.agoLabel(n.readAt, now) : s;
    }
}
