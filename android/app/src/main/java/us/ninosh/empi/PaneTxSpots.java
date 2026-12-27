package us.ninosh.empi;

import android.content.Context;

import org.json.JSONException;
import org.json.JSONObject;

import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Where each transcript was left being read (web scrollMemory.ts spots): the message at the top of the view and how far
 * below the top its first line sat. Kept for this run of the app, and for the next while it follows within half an
 * hour, so a phone that killed the app between two panes comes back to the same place.
 */
final class PaneTxSpots {
    static final String KEY = "em-pi.reading-spots";
    static final long FRESH_MS = 30 * 60 * 1000L;
    /** A flick's scroll events cost one write, not sixty. */
    private static final long WRITE_EVERY_MS = 500;
    private static final Map<String, Spot> SPOTS = new LinkedHashMap<>();
    private static boolean hydrated;
    private static boolean dirty;
    private static long nextWrite;

    /** `offset` is negative when the message runs off the top of the screen. */
    static final class Spot {
        final String id;
        final int offset;

        Spot(String id, int offset) {
            this.id = id;
            this.offset = offset;
        }
    }

    private PaneTxSpots() {}

    /** The spots in a stored line, as a fresh visit reads them: none when it is missing, corrupt or older than the wait; one without a message or with an unusable offset is dropped. */
    static Map<String, Spot> parse(String raw, long now) {
        Map<String, Spot> out = new LinkedHashMap<>();
        if (raw == null || raw.isEmpty()) return out;
        try {
            JSONObject read = new JSONObject(raw);
            JSONObject all = read.optJSONObject("spots");
            if (!read.has("at") || now - read.optLong("at") > FRESH_MS || all == null) return out;
            for (Iterator<String> keys = all.keys(); keys.hasNext();) {
                String key = keys.next();
                JSONObject s = all.optJSONObject(key);
                if (s == null) continue;
                String id = s.optString("id");
                double offset = s.optDouble("offset", Double.NaN);
                if (!id.isEmpty() && !Double.isNaN(offset) && !Double.isInfinite(offset)) out.put(key, new Spot(id, (int) Math.round(offset)));
            }
        } catch (JSONException e) {
            return new LinkedHashMap<>();
        }
        return out;
    }

    static String toJson(Map<String, Spot> spots, long now) {
        StringBuilder out = new StringBuilder("{\"at\":").append(now).append(",\"spots\":{");
        boolean first = true;
        for (Map.Entry<String, Spot> e : spots.entrySet()) {
            if (!first) out.append(',');
            first = false;
            out.append(JSONObject.quote(e.getKey())).append(":{\"id\":").append(JSONObject.quote(e.getValue().id)).append(",\"offset\":").append(e.getValue().offset).append('}');
        }
        return out.append("}}").toString();
    }

    private static void hydrate(Context ctx) {
        if (hydrated) return;
        hydrated = true;
        SPOTS.putAll(parse(PaneListPrefs.text(ctx, KEY, null), System.currentTimeMillis()));
    }

    /** Where the transcript was left being read; one nobody stopped short of the newest message asks for nothing. */
    static synchronized Spot of(Context ctx, String session) {
        hydrate(ctx);
        return SPOTS.get(session);
    }

    static synchronized void remember(Context ctx, String session, Spot spot) {
        hydrate(ctx);
        SPOTS.put(session, spot);
        dirty = true;
        if (System.currentTimeMillis() >= nextWrite) flush(ctx);
    }

    /** The reader is back at the newest message: the next visit starts there too. */
    static synchronized void forget(Context ctx, String session) {
        hydrate(ctx);
        if (SPOTS.remove(session) == null) return;
        dirty = true;
        flush(ctx);
    }

    /** Writes what the throttle held back, e.g. when the reader leaves. */
    static synchronized void flush(Context ctx) {
        if (!dirty) return;
        long now = System.currentTimeMillis();
        nextWrite = now + WRITE_EVERY_MS;
        dirty = false;
        PaneListPrefs.setText(ctx, KEY, toJson(SPOTS, now));
    }
}
