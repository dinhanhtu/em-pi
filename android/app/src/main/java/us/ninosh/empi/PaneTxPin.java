package us.ninosh.empi;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/** A pinned message of a session as GET /api/pins?session= lists it (web types Pin), in conversation order. */
final class PaneTxPin {
    final String id;
    final String session;
    /** Where the message starts in the session file: where the session opens when the pin is tapped. */
    final long at;
    private final String kind;
    private final String snippet;
    private final String project;
    private final String title;
    private final String ts;
    private final JSONObject raw;

    private PaneTxPin(JSONObject o) {
        id = o.optString("id");
        session = o.optString("session");
        at = o.optLong("at");
        kind = o.optString("kind");
        snippet = o.optString("snippet");
        project = o.optString("project");
        title = o.optString("title");
        ts = o.optString("ts");
        raw = o;
    }

    static List<PaneTxPin> parse(String json) throws JSONException {
        JSONArray rows = new JSONObject(json).optJSONArray("pins");
        List<PaneTxPin> out = new ArrayList<>();
        for (int i = 0; rows != null && i < rows.length(); i++) out.add(new PaneTxPin(rows.getJSONObject(i)));
        return out;
    }

    /** The pin as a search-result card shows a hit: who said it, when, and the start of it. */
    PaneTxAnswer.Hit hit() {
        return new PaneTxAnswer.Hit(raw);
    }

    /** The pins whose project, title, speaker or snippet contain every typed word, in any case and order (web filterPins). */
    static List<PaneTxPin> filter(List<PaneTxPin> pins, String query) {
        return filter(pins, query, "");
    }

    /** As {@link #filter(List, String)}, within one project; "" means every project. */
    static List<PaneTxPin> filter(List<PaneTxPin> pins, String query, String inProject) {
        String[] words = query.toLowerCase(Locale.ROOT).trim().split("\\s+");
        boolean anyWord = !(words.length == 1 && words[0].isEmpty());
        List<PaneTxPin> out = new ArrayList<>();
        for (PaneTxPin pin : pins) {
            if (!inProject.isEmpty() && !pin.project.equals(inProject)) continue;
            String text = (pin.project + " " + pin.title + " " + PaneTxHitCard.who(pin.kind) + " " + pin.snippet).toLowerCase(Locale.ROOT);
            boolean all = true;
            for (String w : words) all &= !anyWord || text.contains(w);
            if (all) out.add(pin);
        }
        return out;
    }

    /** The projects the pins come from with how many each has, in the order they first appear (web pinProjects). */
    static Map<String, Integer> projects(List<PaneTxPin> pins) {
        Map<String, Integer> counts = new LinkedHashMap<>();
        for (PaneTxPin pin : pins) if (!pin.project.isEmpty()) counts.merge(pin.project, 1, Integer::sum);
        return counts;
    }

    /** What a search box can complete to: the projects, then the titles of the sessions (web AllPins names). */
    static List<String> names(List<PaneTxPin> pins) {
        List<String> out = new ArrayList<>(projects(pins).keySet());
        for (PaneTxPin pin : pins) if (!pin.title.isEmpty()) out.add(pin.title);
        return out;
    }

    /** The small line over a pin in the all-sessions list: where it is from, who said it and when. */
    String line() {
        List<String> parts = new ArrayList<>();
        parts.add(project.isEmpty() ? session.substring(0, Math.min(8, session.length())) : project);
        if (!title.isEmpty()) parts.add(title);
        parts.add(PaneTxHitCard.who(kind));
        String stamp = PaneTxFoot.stamp(ts);
        if (!stamp.isEmpty()) parts.add(stamp);
        return String.join(" \u00b7 ", parts);
    }

    String text() {
        return snippet.isEmpty() ? "(no text)" : snippet;
    }
}
