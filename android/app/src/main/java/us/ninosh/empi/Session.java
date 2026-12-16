package us.ninosh.empi;

import android.content.Context;
import android.content.SharedPreferences;
import android.webkit.CookieManager;

/** What the background parts share with the activity: the paired server, its cookie, and whether notifications are on. */
final class Session {
    static final String PREFS = "empi";
    static final String KEY_SERVER = "server";
    static final String KEY_NOTIFY = "notify";
    static final String KEY_NOTIFY_PREFS = "notify_prefs";

    private Session() {}

    static SharedPreferences prefs(Context ctx) {
        return ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    static String server(Context ctx) {
        return prefs(ctx).getString(KEY_SERVER, null);
    }

    static boolean notificationsOn(Context ctx) {
        return prefs(ctx).getBoolean(KEY_NOTIFY, true);
    }

    /** The kinds and quiet hours chosen in Devices, as the web app's JSON; null when none were chosen. */
    static String notifyPrefs(Context ctx) {
        return prefs(ctx).getString(KEY_NOTIFY_PREFS, null);
    }

    /** The device's cookie for the paired server, as the dashboard's WebView holds it; null when there is none. */
    static String cookie(Context ctx) {
        String server = server(ctx);
        return server == null ? null : CookieManager.getInstance().getCookie(server);
    }

    /** Whether the service should be running: paired and switched on. */
    static boolean wanted(Context ctx) {
        return server(ctx) != null && notificationsOn(ctx);
    }
}
