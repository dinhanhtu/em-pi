package us.ninosh.empi;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/** A pinned message of a session as GET /api/pins?session= lists it (web types Pin), in conversation order. */
final class PaneTxPin {
    final String id;
    /** Where the message starts in the session file: where the session opens when the pin is tapped. */
    final long at;
    private final String kind;
    private final String snippet;
    private final String project;
    private final String title;
    private final JSONObject raw;

    private PaneTxPin(JSONObject o) {
        id = o.optString("id");
        at = o.optLong("at");
        kind = o.optString("kind");
        snippet = o.optString("snippet");
        project = o.optString("project");
        title = o.optString("title");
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
        String[] words = query.toLowerCase(Locale.ROOT).trim().split("\\s+");
        if (words.length == 1 && words[0].isEmpty()) return pins;
        List<PaneTxPin> out = new ArrayList<>();
        for (PaneTxPin pin : pins) {
            String text = (pin.project + " " + pin.title + " " + PaneTxHitCard.who(pin.kind) + " " + pin.snippet).toLowerCase(Locale.ROOT);
            boolean all = true;
            for (String w : words) all &= text.contains(w);
            if (all) out.add(pin);
        }
        return out;
    }
}
