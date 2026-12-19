package us.ninosh.empi;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * One message between the dashboard page and the app (web/src/appBridge.ts): {@code {id?, op, args}} in, {@code {id, ok, value|error}}
 * out, and {@code {event, ...}} pushed by the app. A request without an id wants no answer.
 */
final class AppMessage {
    final Long id;
    final String op;
    final JSONArray args;

    private AppMessage(Long id, String op, JSONArray args) {
        this.id = id;
        this.op = op;
        this.args = args;
    }

    /** The request in `json`, or null when it is not one. */
    static AppMessage parse(String json) {
        if (json == null) return null;
        try {
            JSONObject o = new JSONObject(json);
            String op = o.optString("op", "");
            if (op.isEmpty()) return null;
            JSONArray args = o.optJSONArray("args");
            return new AppMessage(o.has("id") ? o.optLong("id") : null, op, args == null ? new JSONArray() : args);
        } catch (JSONException e) {
            return null;
        }
    }

    /**
     * Only the main frame of the paired server may use the app: its microphone, its voice and what was shared are the
     * phone's, not the page's. The browser already filters by origin rule; this is the second check, against the server as it is now.
     */
    static boolean allowed(String sourceOrigin, String server, boolean mainFrame) {
        return mainFrame && server != null && server.equalsIgnoreCase(sourceOrigin);
    }

    String ok(Object value) {
        return reply(true, "value", value == null ? JSONObject.NULL : value);
    }

    String fail(String reason) {
        return reply(false, "error", reason == null ? "Failed." : reason);
    }

    private String reply(boolean ok, String key, Object payload) {
        try {
            return new JSONObject().put("id", id).put("ok", ok).put(key, payload).toString();
        } catch (JSONException e) {
            return "{\"id\":" + id + ",\"ok\":false,\"error\":\"Failed.\"}";
        }
    }

    /** An event for the page: `{event, type, id}`. */
    static String event(String name, String type, String id) {
        try {
            return new JSONObject().put("event", name).put("type", type).put("id", id).toString();
        } catch (JSONException e) {
            return "{\"event\":\"" + name + "\"}";
        }
    }
}
