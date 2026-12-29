package us.ninosh.empi;

import android.app.Activity;
import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Calendar;
import java.util.Locale;

/**
 * The weather slot (see {@link WadaVol2}) that colours the aurora. The current `weather_code` and `is_day` come from
 * Open-Meteo (free, no key) for Ha Noi unless the preferences hold a `lat` and `lon`; they are read at most every 30
 * minutes, off the main thread, and the slot and its time are kept in preferences so the next launch paints at once. A failed
 * read changes nothing: the kept slot stays, and with none kept the hour of the day decides.
 */
final class WeatherTheme {
    private static final String PREFS = "weather_theme";
    private static final long TTL_MS = 30 * 60 * 1000L;
    private static final float HANOI_LAT = 21.0285f;
    private static final float HANOI_LON = 105.8542f;

    private WeatherTheme() {}

    /** The slot to paint now: the kept one, else a clear day or a night by the clock. */
    static int slot(Context ctx) {
        SharedPreferences s = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        if (s.contains("slot")) return Math.max(0, Math.min(WadaVol2.SLOTS - 1, s.getInt("slot", WadaVol2.CLEAR)));
        return byHour(Calendar.getInstance().get(Calendar.HOUR_OF_DAY));
    }

    /** With no weather yet: night from 19:00 to 05:59, else a clear day. */
    static int byHour(int hour) {
        return hour < 6 || hour >= 19 ? WadaVol2.FOG_NIGHT : WadaVol2.CLEAR;
    }

    /** WMO weather code and Open-Meteo's is_day (1 day, 0 night) to a slot; night and fog take the darkest ground. */
    static int slotFor(int code, int isDay) {
        if (isDay == 0) return WadaVol2.FOG_NIGHT;
        if (code == 45 || code == 48) return WadaVol2.FOG_NIGHT;
        if (code >= 95) return WadaVol2.STORM;
        if (code == 65 || code == 67 || code == 82 || code == 86) return WadaVol2.STORM;
        if ((code >= 51 && code <= 64) || code == 66 || (code >= 80 && code <= 81)) return WadaVol2.RAIN;
        if (code >= 71 && code <= 77) return WadaVol2.CLOUDY;
        if (code == 85) return WadaVol2.CLOUDY;
        if (code == 3) return WadaVol2.CLOUDY;
        if (code == 2) return WadaVol2.PARTLY;
        return WadaVol2.CLEAR;
    }

    /** Whether a reading taken at `fetchedAt` is still good at `now`. */
    static boolean fresh(long fetchedAt, long now) {
        return fetchedAt > 0 && now >= fetchedAt && now - fetchedAt < TTL_MS;
    }

    /**
     * Reads the weather when the kept one is older than 30 minutes; `changed` runs on the main thread if the slot is not the
     * one that was kept. Does nothing while the kept reading is fresh, and says nothing when the read fails.
     */
    static void refresh(Activity host, Runnable changed) {
        SharedPreferences s = host.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        if (fresh(s.getLong("at", 0L), System.currentTimeMillis())) return;
        int before = slot(host);
        float lat = s.getFloat("lat", HANOI_LAT);
        float lon = s.getFloat("lon", HANOI_LON);
        Bg.run(host, () -> read(lat, lon), (slot, e) -> {
            if (slot == null) return;
            s.edit().putInt("slot", slot).putLong("at", System.currentTimeMillis()).apply();
            if (slot != before) changed.run();
        });
    }

    private static Integer read(float lat, float lon) throws Exception {
        URL url = new URL(String.format(Locale.US, "https://api.open-meteo.com/v1/forecast?latitude=%.4f&longitude=%.4f&current=weather_code,is_day", lat, lon));
        HttpURLConnection c = (HttpURLConnection) url.openConnection();
        c.setConnectTimeout(8000);
        c.setReadTimeout(8000);
        try {
            if (c.getResponseCode() != 200) throw new IOException("Weather answered " + c.getResponseCode());
            try (InputStream in = c.getInputStream()) {
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                byte[] buf = new byte[2048];
                for (int n; (n = in.read(buf)) > 0; ) out.write(buf, 0, n);
                JSONObject now = new JSONObject(out.toString("UTF-8")).getJSONObject("current");
                return slotFor(now.getInt("weather_code"), now.getInt("is_day"));
            }
        } finally {
            c.disconnect();
        }
    }
}
