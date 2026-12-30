package us.ninosh.empi;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/** The phones the PC's lock watches and the devices it sees on the WiFi, from pcnode's /api/lock, and the bodies that pair, unpair and name them (pcnode panel.js). */
final class PcPhones {
    /** pcnode cuts a device name at this many characters. */
    static final int NAME_MAX = 40;

    static final class Target {
        final String ip;
        final String mac;
        final String label;

        Target(JSONObject o) {
            ip = o.optString("ip", "");
            mac = o.optString("mac", "");
            label = o.optString("label", "");
        }
    }

    static final class Neighbor {
        final String ip;
        final String mac;
        final String name;
        final String state;
        /** -1 when the PC has not heard it answer. */
        final int reachedSecs;

        Neighbor(JSONObject o) {
            ip = o.optString("ip", "");
            mac = o.optString("mac", "");
            name = o.optString("name", "");
            state = o.optString("state", "");
            reachedSecs = o.has("reached_secs") && !o.isNull("reached_secs") ? o.optInt("reached_secs", -1) : -1;
        }
    }

    final List<Target> targets = new ArrayList<>();
    final List<Neighbor> neighbors = new ArrayList<>();

    private PcPhones(JSONObject o) {
        JSONArray t = o.optJSONArray("targets");
        for (int i = 0; t != null && i < t.length(); i++) {
            JSONObject x = t.optJSONObject(i);
            if (x != null && !x.optString("ip", "").isEmpty()) targets.add(new Target(x));
        }
        JSONArray n = o.optJSONArray("neighbors");
        for (int i = 0; n != null && i < n.length(); i++) {
            JSONObject x = n.optJSONObject(i);
            if (x != null && !x.optString("ip", "").isEmpty()) neighbors.add(new Neighbor(x));
        }
    }

    static PcPhones parse(String body) throws JSONException {
        return new PcPhones(new JSONObject(body));
    }

    private static boolean sameMac(String a, String b) {
        return !a.isEmpty() && a.equalsIgnoreCase(b);
    }

    /** The device the PC sees for a paired phone, matched by address or by IP. */
    Neighbor seen(Target t) {
        for (Neighbor n : neighbors) if (sameMac(n.mac, t.mac) || n.ip.equals(t.ip)) return n;
        return null;
    }

    boolean isPaired(Neighbor n) {
        for (Target t : targets) if (sameMac(n.mac, t.mac) || n.ip.equals(t.ip)) return true;
        return false;
    }

    /** "6 s ago", how long since the PC heard a device answer; empty when it never did. */
    static String ago(int secs) {
        if (secs < 0) return "";
        if (secs < 60) return secs + " s ago";
        if (secs < 3600) return Math.round(secs / 60f) + " min ago";
        if (secs < 86400) return Math.round(secs / 3600f) + " h ago";
        return Math.round(secs / 86400f) + " d ago";
    }

    private static String named(String name, String ip, String mac) {
        return (name.isEmpty() ? "" : name + " ") + ip + (mac.isEmpty() ? "" : " (" + mac + ")");
    }

    /** "Xiaomi 14 192.168.88.135 (96:22:af:ca:3b:4d) \u00b7 reached 6 s ago", as the panel's paired row. */
    String pairedLine(Target t) {
        Neighbor n = seen(t);
        String name = !t.label.isEmpty() ? t.label : n == null ? "" : n.name;
        String when = n == null ? "" : ago(n.reachedSecs);
        return named(name, t.ip, t.mac) + (when.isEmpty() ? "" : " \u00b7 reached " + when);
    }

    /** The name a device goes by: its own, else the one it was paired under. */
    String nameOf(Neighbor n) {
        if (!n.name.isEmpty()) return n.name;
        for (Target t : targets) if ((sameMac(n.mac, t.mac) || n.ip.equals(t.ip)) && !t.label.isEmpty()) return t.label;
        return "";
    }

    String neighborLine(Neighbor n) {
        String when = ago(n.reachedSecs);
        return named(nameOf(n), n.ip, n.mac) + " \u00b7 " + (when.isEmpty() ? n.state.toLowerCase(Locale.ROOT) : "reached " + when);
    }

    String summary() {
        if (targets.isEmpty()) return "No phone paired. Find my phone, or scan the WiFi and pick it.";
        return targets.size() + (targets.size() == 1 ? " phone paired" : " phones paired");
    }

    String pairBody(Neighbor n) {
        return body("action", "pair", "ip", n.ip, "mac", n.mac, "label", nameOf(n));
    }

    static String unpairBody(String ip) {
        return body("action", "unpair", "ip", ip);
    }

    /** An empty name takes the old one away. */
    static String nameBody(String mac, String label) {
        return body("action", "name", "mac", mac, "label", label);
    }

    static String findBody() {
        return body("action", "pair_phone");
    }

    static String scanBody() {
        return body("action", "scan");
    }

    private static String body(String... pairs) {
        JSONObject o = new JSONObject();
        try {
            for (int i = 0; i < pairs.length; i += 2) o.put(pairs[i], pairs[i + 1]);
        } catch (JSONException impossible) {
            // keys are literals and the values are strings
        }
        return o.toString();
    }
}
