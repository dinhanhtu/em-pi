package us.ninosh.empi;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Calendar;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/** The pure side of the Recent alerts screen: the list as the server sends it, what a tap opens, the filter and the day headings (web Alerts.tsx, logic.ts). */
final class AlertsLogic {
    private static final Map<String, String> KINDS = new HashMap<>();

    static {
        KINDS.put("needs", "needs you");
        KINDS.put("finish", "finished");
        KINDS.put("idle", "looks idle");
        KINDS.put("digest", "daily summary");
        KINDS.put("budget", "budget");
        KINDS.put("quota", "quota");
        KINDS.put("stalled", "quiet mid-run");
        KINDS.put("gate", "routine question");
    }

    private AlertsLogic() {}

    static final class Alert {
        final String id;
        final long at;
        final String title;
        final String body;
        final String kind;
        final String paneId;
        final String view;
        final boolean held;
        final boolean muted;

        Alert(String id, long at, String title, String body, String kind, String paneId, String view, boolean held, boolean muted) {
            this.id = id;
            this.at = at;
            this.title = title;
            this.body = body;
            this.kind = kind;
            this.paneId = paneId;
            this.view = view;
            this.held = held;
            this.muted = muted;
        }

        boolean unsent() {
            return held || muted;
        }
    }

    static List<Alert> parse(String json) throws JSONException {
        JSONArray rows = new JSONObject(json).getJSONArray("alerts");
        List<Alert> out = new ArrayList<>();
        for (int i = 0; i < rows.length(); i++) {
            JSONObject o = rows.getJSONObject(i);
            out.add(new Alert(o.getString("id"), o.optLong("at"), o.optString("title"), o.optString("body"), o.isNull("kind") ? null : o.optString("kind"),
                o.isNull("paneId") ? null : o.optString("paneId"), o.isNull("view") ? null : o.optString("view"), o.optBoolean("held"), o.optBoolean("muted")));
        }
        return out;
    }

    private static String kindLabel(Alert a) {
        return a.kind == null ? "alert" : KINDS.containsKey(a.kind) ? KINDS.get(a.kind) : a.kind;
    }

    private static String note(Alert a) {
        return a.held ? "held by snooze" : a.muted ? "pane muted, not sent" : "";
    }

    /** "needs you · 12m ago", plus why an alert that was never sent was not. */
    static String sub(Alert a, long now) {
        StringBuilder b = new StringBuilder(kindLabel(a)).append(" \u00b7 ").append(StatsLogic.agoLabel(a.at, now));
        if (!note(a).isEmpty()) b.append(" \u00b7 ").append(note(a));
        return b.toString();
    }

    /** What a tap opens: "pane:<id>" for a pane, "stats", "inbox" or "monitor" for a view, null when it names nothing. */
    static String route(Alert a) {
        if (a.paneId != null && PaneIds.valid(a.paneId)) return "pane:" + a.paneId;
        return "stats".equals(a.view) || "inbox".equals(a.view) || "monitor".equals(a.view) ? a.view : null;
    }

    /** Held or muted ones only when asked, and those holding every typed word across kind, title, body and the held note. */
    static List<Alert> filter(List<Alert> alerts, boolean heldOnly, String query) {
        List<String> words = new ArrayList<>(Arrays.asList(query.toLowerCase().trim().split("\\s+")));
        words.remove("");
        List<Alert> out = new ArrayList<>();
        for (Alert a : alerts) {
            if (heldOnly && !a.unsent()) continue;
            String all = (kindLabel(a) + " " + a.title + " " + a.body + " " + note(a)).toLowerCase();
            boolean every = true;
            for (String w : words) every &= all.contains(w);
            if (every) out.add(a);
        }
        return out;
    }

    /** How many alerts a snooze held back came after `seen`: the badge on the snooze moon. */
    static int heldSince(List<Alert> alerts, long seen) {
        int n = 0;
        for (Alert a : alerts) if (a.held && a.at > seen) n++;
        return n;
    }

    static int unsent(List<Alert> alerts) {
        int n = 0;
        for (Alert a : alerts) if (a.unsent()) n++;
        return n;
    }

    private static boolean sameDay(Calendar a, Calendar b) {
        return a.get(Calendar.YEAR) == b.get(Calendar.YEAR) && a.get(Calendar.DAY_OF_YEAR) == b.get(Calendar.DAY_OF_YEAR);
    }

    /** "Today", "Yesterday", else the weekday and date (with the year once it is not this year's). */
    static String dayHeading(long ms, long now) {
        Calendar at = Calendar.getInstance();
        at.setTimeInMillis(ms);
        Calendar today = Calendar.getInstance();
        today.setTimeInMillis(now);
        if (sameDay(at, today)) return "Today";
        today.add(Calendar.DAY_OF_YEAR, -1);
        if (sameDay(at, today)) return "Yesterday";
        boolean sameYear = at.get(Calendar.YEAR) == today.get(Calendar.YEAR);
        return new SimpleDateFormat(sameYear ? "EEE d MMM" : "EEE d MMM yyyy", Locale.UK).format(at.getTime());
    }

    /** The heading to show above each alert that starts a new day, by alert id; the list is newest first. */
    static Map<String, String> dayHeadings(List<Alert> alerts, long now) {
        Map<String, String> out = new LinkedHashMap<>();
        String prev = "";
        for (Alert a : alerts) {
            String heading = dayHeading(a.at, now);
            Calendar c = Calendar.getInstance();
            c.setTimeInMillis(a.at);
            String key = c.get(Calendar.YEAR) + "-" + c.get(Calendar.DAY_OF_YEAR);
            if (!key.equals(prev)) out.put(a.id, heading);
            prev = key;
        }
        return out;
    }
}
