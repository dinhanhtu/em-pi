package us.ninosh.empi;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

/** What a run's steps printed (GET /api/routines/:name/output?key=...): one block per step that printed anything. */
final class RoutineOutputs {
    static final class Out {
        String id;
        String status;
        String text;
        boolean truncated;

        /** "scan \u00b7 done" or "scan \u00b7 failed \u00b7 last part"; the server keeps only the end of a long output. */
        String heading() {
            return id + " \u00b7 " + status + (truncated ? " \u00b7 last part" : "");
        }
    }

    private RoutineOutputs() {}

    static List<Out> parse(String json) throws JSONException {
        List<Out> out = new ArrayList<>();
        JSONArray steps = new JSONObject(json).optJSONArray("steps");
        for (int i = 0; steps != null && i < steps.length(); i++) {
            JSONObject s = steps.optJSONObject(i);
            if (s == null) continue;
            Out o = new Out();
            o.id = s.optString("id");
            o.status = s.optString("status");
            o.text = s.optString("text");
            o.truncated = s.optBoolean("truncated", false);
            out.add(o);
        }
        return out;
    }
}
