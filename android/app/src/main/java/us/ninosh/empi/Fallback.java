package us.ninosh.empi;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.function.Predicate;
import java.util.regex.Pattern;

/**
 * The other addresses of the paired server: its tailnet one (https, "near": a phone on the PC's Wi-Fi reaches it over
 * Tailscale's direct path) and its public Cloudflare URL. Each is the same server and the same device, so the device's
 * token is reused there. The app opens the first of near, paired, public that answers.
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

    /** The addresses to try, best first: near (tailnet), paired, public; each once, none null. */
    static List<String> order(String near, String paired, String fallback) {
        List<String> all = new ArrayList<>(3);
        for (String o : new String[] {near, paired, fallback}) if (o != null && !all.contains(o)) all.add(o);
        return all;
    }

    /**
     * The first address in {@code order} that answers, else {@code paired}. The probes run side by side, so a dead
     * address costs one timeout in all, not one each.
     */
    static String choose(List<String> order, String paired, Predicate<String> reachable) {
        if (order.size() < 2) return paired;
        ExecutorService pool = Executors.newFixedThreadPool(order.size());
        try {
            List<Future<Boolean>> answers = new ArrayList<>(order.size());
            for (String origin : order) answers.add(pool.submit(() -> reachable.test(origin)));
            for (int i = 0; i < order.size(); i++) {
                try {
                    if (answers.get(i).get()) return order.get(i);
                } catch (ExecutionException e) {
                    // a probe that threw counts as not answering
                } catch (InterruptedException e) {
                    Thread.currentThread().interrupt();
                    return paired;
                }
            }
            return paired;
        } finally {
            pool.shutdownNow();
        }
    }

    /** The address after {@code current} in {@code order}, or null when it is the last (or not in the list). */
    static String next(List<String> order, String current) {
        int at = order.indexOf(current);
        return at < 0 || at + 1 >= order.size() ? null : order.get(at + 1);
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

    /** Asks the paired server for its tailnet and public addresses and remembers them as near and fallback. Blocking: call off the main thread. */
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
                JSONObject reply = new JSONObject(buf.toString(StandardCharsets.UTF_8.name()));
                String found = accept(server, reply.optString("url"));
                String near = accept(server, reply.optString("tailnet"));
                SharedPreferences.Editor edit = Session.prefs(ctx).edit();
                if (found != null) edit.putString(Session.KEY_FALLBACK, found);
                if (near != null) edit.putString(Session.KEY_NEAR, near);
                edit.apply();
            } finally {
                c.disconnect();
            }
        } catch (Exception e) {
            // not learned now: the next launch asks again
        }
    }
}
