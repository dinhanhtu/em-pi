package us.ninosh.empi;

import android.content.Context;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.function.Predicate;
import java.util.regex.Pattern;

/**
 * The second address of the paired server (its public Cloudflare URL), used when the paired one - a LAN or Tailscale
 * address - cannot be reached. It is the same server and the same device, so the device's token is reused there.
 */
final class Fallback {
    /** Tailscale's CGNAT range 100.64.0.0/10: plain HTTP is acceptable there because the tunnel encrypts it. */
    private static final Pattern TAILNET = Pattern.compile("^http://100\\.(6[4-9]|[7-9]\\d|1[01]\\d|12[0-7])\\.\\d{1,3}\\.\\d{1,3}(:\\d+)?$");

    private Fallback() {}

    /**
     * The origin to remember as the fallback for a server paired at {@code primary}, or null. Only an https address
     * is taken, and only when it was learned over a channel that cannot be tampered with, since the device's token
     * goes to whatever address this returns.
     */
    static String accept(String primary, String candidate) {
        String from = Origins.of(primary);
        String to = Origins.of(candidate);
        if (from == null || to == null || from.equals(to) || !to.startsWith("https://")) return null;
        return from.startsWith("https://") || TAILNET.matcher(from).matches() ? to : null;
    }

    /** The value of one cookie in a {@code Cookie:} header as the WebView's CookieManager returns it; null when absent. */
    static String cookieValue(String header, String name) {
        if (header == null) return null;
        for (String part : header.split(";")) {
            String p = part.trim();
            if (p.startsWith(name + "=") && p.length() > name.length() + 1) return p.substring(name.length() + 1);
        }
        return null;
    }

    /** The paired address while it answers, else the fallback while that answers, else the paired address again. */
    static String pick(String primary, String fallback, Predicate<String> reachable) {
        if (fallback == null || reachable.test(primary)) return primary;
        return reachable.test(fallback) ? fallback : primary;
    }

    /** Whether the server at {@code origin} answers at all (any HTTP status): a quick check, so call it off the main thread. */
    static boolean reachable(String origin) {
        try {
            HttpURLConnection c = (HttpURLConnection) new URL(origin + "/").openConnection();
            try {
                c.setConnectTimeout(2_500);
                c.setReadTimeout(2_500);
                c.setInstanceFollowRedirects(false);
                c.getResponseCode();
                return true;
            } finally {
                c.disconnect();
            }
        } catch (IOException e) {
            return false;
        }
    }

    /** Asks the paired server for its public address and remembers it as the fallback. Blocking: call off the main thread. */
    static void learn(Context ctx, String server) {
        String cookie = Session.cookie(ctx, server);
        if (cookie == null) return;
        try {
            HttpURLConnection c = (HttpURLConnection) new URL(server + "/api/public-url").openConnection();
            try {
                c.setRequestProperty("Cookie", cookie);
                c.setConnectTimeout(5_000);
                c.setReadTimeout(5_000);
                if (c.getResponseCode() != 200) return;
                ByteArrayOutputStream buf = new ByteArrayOutputStream();
                try (InputStream in = c.getInputStream()) {
                    byte[] chunk = new byte[1024];
                    for (int n; (n = in.read(chunk)) > 0 && buf.size() < 8192; ) buf.write(chunk, 0, n);
                }
                String found = accept(server, new JSONObject(buf.toString(StandardCharsets.UTF_8.name())).optString("url"));
                if (found != null) Session.prefs(ctx).edit().putString(Session.KEY_FALLBACK, found).apply();
            } finally {
                c.disconnect();
            }
        } catch (Exception e) {
            // not learned now: the next launch asks again
        }
    }
}
