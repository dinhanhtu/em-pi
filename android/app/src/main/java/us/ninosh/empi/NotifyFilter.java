package us.ninosh.empi;

import org.json.JSONException;
import org.json.JSONObject;

import java.util.Calendar;
import java.util.TimeZone;

/**
 * Which events this app shows, from the choices saved in Devices (the same JSON the web app keeps per browser, see
 * mobile/push-prefs.ts): a kind switched off is dropped, so is everything inside quiet hours. A kind the person
 * never chose is on, except "stalled", which is off until switched on. An event with no kind (the test button) always shows.
 */
final class NotifyFilter {
    private NotifyFilter() {}

    static boolean wants(String prefsJson, String kind, long nowMillis) {
        if (kind == null || kind.isEmpty() || prefsJson == null || prefsJson.isEmpty()) return !"stalled".equals(kind);
        JSONObject p;
        try {
            p = new JSONObject(prefsJson);
        } catch (JSONException e) {
            return !"stalled".equals(kind);
        }
        boolean on = "stalled".equals(kind) ? p.optBoolean("stalled", false) : p.optBoolean(kind, true);
        return on && !quiet(p.optJSONObject("quiet"), nowMillis);
    }

    private static boolean quiet(JSONObject q, long now) {
        if (q == null) return false;
        int from = minutes(q.optString("from"));
        int to = minutes(q.optString("to"));
        if (from < 0 || to < 0 || from == to) return false;
        TimeZone zone = TimeZone.getTimeZone(q.optString("tz", "UTC")); // an unknown zone name reads as UTC; the web app only saves valid ones
        Calendar c = Calendar.getInstance(zone);
        c.setTimeInMillis(now);
        int at = c.get(Calendar.HOUR_OF_DAY) * 60 + c.get(Calendar.MINUTE);
        return from < to ? at >= from && at < to : at >= from || at < to;
    }

    private static int minutes(String hhmm) {
        if (hhmm.length() != 5 || hhmm.charAt(2) != ':') return -1;
        try {
            int h = Integer.parseInt(hhmm.substring(0, 2));
            int m = Integer.parseInt(hhmm.substring(3));
            return h < 24 && m < 60 && h >= 0 && m >= 0 ? h * 60 + m : -1;
        } catch (NumberFormatException e) {
            return -1;
        }
    }
}
