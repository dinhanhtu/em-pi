package us.ninosh.empi;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.TreeSet;

/** What GET /api/autopilot says, and the wording and lists the Inbox card builds from it (web AutopilotCard.tsx, autopilotBanner.ts). */
final class AutopilotState {
    static final int[] FOR_MINUTES = {60, 240, 720};
    static final String[] FOR_LABELS = {"1 hour", "4 hours", "12 hours"};
    static final int[] WAITS = {0, 1, 2, 5, 10};
    static final String PROJECT = "project:";
    static final int LOG_SHOWN = 8;

    static final class Entry {
        long at;
        String id;
        String title;
        String action;
        String answer;
        String why;

        /** "just now" or "5m ago". */
        String ago(long now) {
            String t = PaneOrder.timeAgo(at, now);
            return t.equals("now") ? "just now" : t + " ago";
        }

        /** What autopilot did with it, in the web's words. */
        String line() {
            if (action.equals("answered")) return "Autopilot answered: " + (answer == null ? "" : answer) + " (" + why + ")";
            if (action.equals("resolved")) return "Not waiting any more: " + why;
            return "Left for you: " + why;
        }
    }

    static final String EXPLAIN = "While on, a question nobody has answered for the wait time below is answered: \"commit and push?\" is approved, "
        + "the option an agent marked recommended is taken, and a permission dialog gets a plain Yes (not \"always\" or \"for this session\"). "
        + "Routines' typed questions get \"do the best\"; a pane that needs typing is only logged, with the best option suggested. "
        + "Everything it does goes in the log and the end-of-day summary. It never approves a command the guard refused or anything destructive; "
        + "those, and anything with no recommendation, stay for you and are logged as left, then noted again once they stop waiting.";

    long until;
    boolean hasUntil;
    boolean commit;
    boolean choices;
    int wait;
    boolean active;
    final List<String> skip = new ArrayList<>();
    final List<Entry> log = new ArrayList<>();

    static AutopilotState parse(String json) throws JSONException {
        JSONObject o = new JSONObject(json);
        JSONObject s = o.getJSONObject("settings");
        AutopilotState a = new AutopilotState();
        a.hasUntil = !s.isNull("until");
        a.until = a.hasUntil ? s.getLong("until") : 0;
        a.commit = s.optBoolean("commit");
        a.choices = s.optBoolean("choices");
        a.wait = s.optInt("wait");
        a.active = o.optBoolean("active");
        JSONArray skip = s.optJSONArray("skip");
        for (int i = 0; skip != null && i < skip.length(); i++) a.skip.add(skip.getString(i));
        JSONArray log = o.optJSONArray("log");
        for (int i = 0; log != null && i < log.length(); i++) {
            JSONObject l = log.getJSONObject(i);
            Entry e = new Entry();
            e.at = l.optLong("at");
            e.id = l.optString("id");
            e.title = l.optString("title");
            e.action = l.optString("action");
            e.answer = l.isNull("answer") ? null : l.optString("answer", null);
            e.why = l.optString("why");
            a.log.add(e);
        }
        return a;
    }

    /** The names of the routines em knows, from GET /api/routines. */
    static List<String> routineNames(String json) throws JSONException {
        List<String> names = new ArrayList<>();
        JSONArray known = new JSONObject(json).optJSONArray("known");
        for (int i = 0; known != null && i < known.length(); i++) names.add(known.getJSONObject(i).getString("name"));
        return names;
    }

    /** "Autopilot · on until 3:05 PM" or "Autopilot · off". */
    String title(DateTimeFormatter clock, ZoneId zone) {
        if (!active || !hasUntil) return "Autopilot \u00b7 off";
        return "Autopilot \u00b7 on until " + clock.format(Instant.ofEpochMilli(until).atZone(zone));
    }

    /** The line under a closed, switched-off card. */
    String hint() {
        return log.isEmpty() ? "Tap to turn it on for a while" : log.size() + " in its log \u00b7 tap to turn it on for a while";
    }

    /** While it is on, only the lengths that really extend it: a shorter one would cut it short under an "Extend to" label. */
    List<Integer> presets(long now) {
        List<Integer> out = new ArrayList<>();
        for (int i = 0; i < FOR_MINUTES.length; i++) {
            if (!(active && hasUntil) || now + FOR_MINUTES[i] * 60_000L > until) out.add(i);
        }
        return out;
    }

    /** The routines (and, with the project prefix, the projects) to list: those that exist plus any already left out, sorted. */
    List<String> choices(Collection<String> existing, boolean projects) {
        TreeSet<String> all = new TreeSet<>();
        for (String n : existing) all.add(projects ? PROJECT + n : n);
        for (String n : skip) if (n.startsWith(PROJECT) == projects) all.add(n);
        return new ArrayList<>(all);
    }

    /** The POST body that leaves `name` out (or back in) of autopilot's answers. */
    String skipBody(String name, boolean left) {
        JSONArray next = new JSONArray();
        for (String n : skip) if (!n.equals(name)) next.put(n);
        if (left) next.put(name);
        return "{\"skip\":" + next + "}";
    }

    /** `value` is a number or a boolean, so its text is already JSON. */
    static String body(String key, Object value) {
        return "{\"" + key + "\":" + value + "}";
    }

    /** The folder name of a pane's working directory, as the web's projectOf. */
    static String projectOf(String cwd) {
        String[] parts = cwd.split("/");
        for (int i = parts.length - 1; i >= 0; i--) if (!parts[i].isEmpty()) return parts[i];
        return cwd;
    }

    static List<String> projectNames(List<PaneInfo> panes) {
        TreeSet<String> names = new TreeSet<>();
        for (PaneInfo q : panes) if (q.cwd != null && !q.cwd.isEmpty()) names.add(projectOf(q.cwd));
        return new ArrayList<>(names);
    }

    static String waitLabel(int minutes) {
        return minutes == 0 ? "none" : String.valueOf(minutes);
    }
}
