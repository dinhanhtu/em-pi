package us.ninosh.empi;

import android.content.Context;
import android.content.SharedPreferences;
import android.webkit.CookieManager;

import java.util.List;

/** What the background parts share with the activity: the paired server, its cookie, and whether notifications are on. */
final class Session {
    static final String PREFS = "empi";
    static final String KEY_SERVER = "server";
    static final String KEY_FALLBACK = "fallback";
    static final String KEY_NEAR = "near";
    static final String KEY_NOTIFY = "notify";
    static final String KEY_NOTIFY_PREFS = "notify_prefs";

    private Session() {}

    static SharedPreferences prefs(Context ctx) {
        return ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    static String server(Context ctx) {
        return prefs(ctx).getString(KEY_SERVER, null);
    }

    /** The server's other address (its public one), learned while paired; null when it has none. */
    static String fallback(Context ctx) {
        return prefs(ctx).getString(KEY_FALLBACK, null);
    }

    /** The server's tailnet address, tried before the paired one (a phone on the PC's network reaches it directly); null when unknown. */
    static String near(Context ctx) {
        return prefs(ctx).getString(KEY_NEAR, null);
    }

    /** Every address of the server, best first. */
    static List<String> addresses(Context ctx) {
        return Fallback.order(near(ctx), server(ctx), fallback(ctx));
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
        return cookie(ctx, server(ctx));
    }

    /** The device's cookie for one of the server's addresses; the other addresses get the paired address's device token first. */
    static String cookie(Context ctx, String origin) {
        if (origin == null) return null;
        if (origin.equals(fallback(ctx)) || origin.equals(near(ctx))) mirrorCookie(ctx);
        return CookieManager.getInstance().getCookie(origin);
    }

    /** Copies the device token to the other addresses: a cookie belongs to one host, but it is one server and one device. */
    static void mirrorCookie(Context ctx) {
        String server = server(ctx);
        if (server == null) return;
        CookieManager cookies = CookieManager.getInstance();
        String token = Fallback.cookieValue(cookies.getCookie(server), "dash_token");
        if (token == null) return;
        boolean copied = false;
        for (String other : new String[] {near(ctx), fallback(ctx)}) {
            if (other == null || token.equals(Fallback.cookieValue(cookies.getCookie(other), "dash_token"))) continue;
            cookies.setCookie(other, "dash_token=" + token + "; Path=/; Max-Age=31536000; Secure; HttpOnly; SameSite=Lax");
            copied = true;
        }
        if (copied) cookies.flush();
    }

    /** Whether the service should be running: paired and switched on. */
    static boolean wanted(Context ctx) {
        return server(ctx) != null && notificationsOn(ctx);
    }
}
