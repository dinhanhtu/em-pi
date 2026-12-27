package us.ninosh.empi;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

/** One step of a session search: the matches found and where the next, older step starts (null at the start of the session). */
final class PaneTxAnswer {
    static final class Hit {
        final String id;
        final long at;
        final String kind;
        final String tool;
        final String ts;
        final String snippet;

        Hit(JSONObject o) {
            id = o.optString("id");
            at = o.optLong("at");
            kind = o.optString("kind");
            tool = o.optString("tool");
            ts = o.optString("ts");
            snippet = o.optString("snippet");
        }
    }

    final List<Hit> hits = new ArrayList<>();
    final Long cursor;
    final long size;

    PaneTxAnswer(String json) throws JSONException {
        JSONObject o = new JSONObject(json);
        JSONArray arr = o.optJSONArray("hits");
        for (int i = 0; arr != null && i < arr.length(); i++) hits.add(new Hit(arr.getJSONObject(i)));
        cursor = o.isNull("cursor") ? null : o.getLong("cursor");
        size = o.optLong("size");
    }
}
