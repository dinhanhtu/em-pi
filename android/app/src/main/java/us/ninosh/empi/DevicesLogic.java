package us.ninosh.empi;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.regex.Pattern;

/** The pure side of the Devices screen: the paired list as the server sends it, how this phone reaches the server, and the confirm wording (web Devices.tsx, connection.ts). */
final class DevicesLogic {
    private static final Pattern TAILNET_IP = Pattern.compile("^100\\.(6[4-9]|[7-9]\\d|1[01]\\d|12[0-7])\\.\\d{1,3}\\.\\d{1,3}$");
    private static final Pattern PRIVATE_IP = Pattern.compile("^(10\\.\\d{1,3}|192\\.168|172\\.(1[6-9]|2\\d|3[01]))\\.\\d{1,3}\\.\\d{1,3}$");

    private DevicesLogic() {}

    static final class Device {
        final String id;
        final String name;
        final long createdAt;
        final long lastSeen;
        final boolean current;

        Device(String id, String name, long createdAt, long lastSeen, boolean current) {
            this.id = id;
            this.name = name;
            this.createdAt = createdAt;
            this.lastSeen = lastSeen;
            this.current = current;
        }
    }

    /** How the server was reached: a short label, the host, and what to try when it is not the nearest route (null when nothing to suggest). */
    static final class Route {
        final String label;
        final String host;
        final String hint;

        Route(String label, String host, String hint) {
            this.label = label;
            this.host = host;
            this.hint = hint;
        }
    }

    static List<Device> parse(String json) throws JSONException {
        JSONArray rows = new JSONObject(json).getJSONArray("devices");
        List<Device> out = new ArrayList<>();
        for (int i = 0; i < rows.length(); i++) {
            JSONObject d = rows.getJSONObject(i);
            out.add(new Device(d.getString("id"), d.optString("name", "Device"), d.optLong("createdAt"), d.optLong("lastSeen"), d.optBoolean("current")));
        }
        return out;
    }

    /** A pairing code as `POST /api/pair` answers it: the address the other device opens and how many seconds it lives. */
    static final class Pairing {
        final String url;
        final long expiresIn;

        Pairing(String url, long expiresIn) {
            this.url = url;
            this.expiresIn = expiresIn;
        }
    }

    static Pairing parsePairing(String json) throws JSONException {
        JSONObject o = new JSONObject(json);
        return new Pairing(o.getString("url"), o.getLong("expiresIn"));
    }

    /** Minutes and seconds left, "1:05" (web countdownLabel). */
    static String countdown(long seconds) {
        long s = Math.max(0, seconds);
        return (s / 60) + ":" + (s % 60 < 10 ? "0" : "") + (s % 60);
    }

    /** The hostname of an address the server reports, or null when it is absent or not a URL. */
    static String hostOf(String url) {
        if (url == null || url.isEmpty() || url.equals("null")) return null;
        try {
            return new java.net.URI(url).getHost();
        } catch (java.net.URISyntaxException bad) {
            return null;
        }
    }

    static Route route(String host, String publicHost, String tailnetHost) {
        String h = host.toLowerCase(Locale.ROOT);
        if (h.equals("localhost") || h.equals("::1") || h.startsWith("127.")) return new Route("This PC", h, null);
        if (h.endsWith(".ts.net") || TAILNET_IP.matcher(h).matches() || h.equals(tailnetHost)) return new Route("Tailscale", h, null);
        if (h.equals(publicHost)) {
            String hint = tailnetHost == null ? null : "The app tries " + tailnetHost + " first. It did not reach it: Tailscale may be off on the phone, or the app has not learned it yet (close and reopen the app once).";
            return new Route("Public tunnel", h, hint);
        }
        if (PRIVATE_IP.matcher(h).matches()) return new Route("Local network", h, null);
        return new Route("Another address", h, null);
    }

    static int others(List<Device> all) {
        int n = 0;
        for (Device d : all) if (!d.current) n++;
        return n;
    }

    static String sub(Device d, long now) {
        return "Paired " + StatsLogic.agoLabel(d.createdAt, now) + " \u00b7 last seen " + StatsLogic.agoLabel(d.lastSeen, now);
    }

    static String revokeQuestion(Device d) {
        return d.current ? "Revoke " + d.name + "? That is this device: it is signed out." : "Revoke " + d.name + "? It is signed out.";
    }

    static String revokeOthersQuestion(int n) {
        return "Revoke " + (n == 1 ? "the other device" : "the other " + n + " devices") + "? " + (n == 1 ? "It is" : "They are") + " signed out; this one stays.";
    }
}
