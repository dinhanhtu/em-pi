package us.ninosh.empi;

import org.json.JSONException;
import org.json.JSONObject;

/** The notification choices as the web's Devices page keeps them (web NotifyPrefs.tsx, DigestSettings.tsx), edited as JSON text; what NotifyFilter reads. */
final class NotifyPrefsLogic {
    private NotifyPrefsLogic() {}

    /** Key, label and hint of each kind a device can switch off. */
    static final String[][] KINDS = {
        {"needs", "Needs you", "an agent is waiting on a question"},
        {"finish", "Finished", "an omp run ended"},
        {"idle", "Looks idle", "an agent went quiet (a guess, can be wrong)"},
        {"digest", "Daily summary", "the day's cost and tokens, once a day"},
        {"budget", "Daily budget", "the day's cost passed the limit you set"},
        {"quota", "Quota running low", "a 5h or 7d quota is nearly used up (checked every 15 minutes)"},
        {"gate", "Routine questions and failures", "a routine is waiting for your answer, or a run failed"},
        {"stalled", "Quiet mid-run", "an omp run wrote nothing for 15 minutes (off unless you turn it on; a slow command looks the same)"},
    };

    /** A kind's one line beside its box. */
    static String line(String[] kind) {
        return kind[1] + " \u00b7 " + kind[2];
    }

    /** What "Send now" tells the person: `sent` is how many devices the server reached. */
    static String testNote(int sent) {
        return sent > 0 ? "Sent." : "Nothing received it: no browser has notifications on and no app is connected to the server right now.";
    }

    private static JSONObject read(String json) {
        try {
            return json == null || json.isEmpty() ? new JSONObject() : new JSONObject(json);
        } catch (JSONException e) {
            return new JSONObject();
        }
    }

    /** A kind never chosen is on, except "stalled". */
    static boolean on(String json, String key) {
        return read(json).optBoolean(key, !"stalled".equals(key));
    }

    static String with(String json, String key, boolean on) {
        JSONObject o = read(json);
        try {
            o.put(key, on);
        } catch (JSONException e) {
            throw new IllegalStateException(e);
        }
        return o.toString();
    }

    /** {from, to, zone} of the quiet hours, or null when there are none. */
    static String[] quiet(String json) {
        JSONObject q = read(json).optJSONObject("quiet");
        return q == null ? null : new String[] {q.optString("from", "22:00"), q.optString("to", "07:00"), q.optString("tz", "UTC")};
    }

    /** Sets the quiet hours, or removes them when `q` is null. */
    static String withQuiet(String json, String[] q) {
        JSONObject o = read(json);
        try {
            if (q == null) {
                o.put("quiet", JSONObject.NULL);
            } else {
                o.put("quiet", new JSONObject().put("from", q[0]).put("to", q[1]).put("tz", q[2]));
            }
        } catch (JSONException e) {
            throw new IllegalStateException(e);
        }
        return o.toString();
    }

    static String time(int hour, int minute) {
        return String.format(java.util.Locale.ROOT, "%02d:%02d", hour, minute);
    }

    /** The hour of an "HH:mm", for the time picker. */
    static int hour(String hhmm) {
        return hhmm.length() == 5 ? Integer.parseInt(hhmm.substring(0, 2)) : 0;
    }

    static int minute(String hhmm) {
        return hhmm.length() == 5 ? Integer.parseInt(hhmm.substring(3)) : 0;
    }

    /** The body that saves the daily summary with one field changed; `value` is a Boolean, a "HH:mm" or a dollar amount (null for off). */
    static String digestBody(JSONObject now, String field, Object value, String zone) throws JSONException {
        JSONObject o = new JSONObject()
            .put("enabled", now.optBoolean("enabled"))
            .put("time", now.optString("time", "08:00"))
            .put("budget", now.isNull("budget") ? JSONObject.NULL : now.get("budget"))
            .put("routineBudget", now.isNull("routineBudget") ? JSONObject.NULL : now.get("routineBudget"))
            .put("tz", zone);
        o.put(field, value == null ? JSONObject.NULL : value);
        return o.toString();
    }

    /** What the person typed as a limit: "" is off (null); a number is kept; anything else is not a limit (NaN). */
    static Double dollars(String text) {
        String t = text.trim();
        if (t.isEmpty()) return null;
        try {
            double v = Double.parseDouble(t);
            return v > 0 && !Double.isInfinite(v) ? v : Double.NaN;
        } catch (NumberFormatException e) {
            return Double.NaN;
        }
    }

    /** A limit as it is shown in its box: no ".0" on a whole number, empty for off. */
    static String shown(JSONObject digest, String field) {
        if (digest.isNull(field)) return "";
        return shown(digest.optDouble(field));
    }

    static String shown(double v) {
        return v == Math.rint(v) ? String.valueOf((long) v) : String.valueOf(v);
    }

    static String levelBody(int percent) {
        return "{\"level\":" + percent + "}";
    }
}
