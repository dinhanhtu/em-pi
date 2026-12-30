package us.ninosh.empi;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

/** What the "This PC" screen reads from the pcnode sidecar (through the dashboard's /pcnode proxy) and the bodies it writes back (web PcNode + pcnode panel.js). */
final class PcLogic {
    static final String SINK = "@DEFAULT_AUDIO_SINK@";
    static final String SOURCE = "@DEFAULT_AUDIO_SOURCE@";

    private PcLogic() {}

    static final class Level {
        final int pct;
        final boolean muted;

        Level(JSONObject o) {
            pct = (int) Math.round(o.optDouble("volume", 0) * 100);
            muted = o.optBoolean("muted", false);
        }
    }

    static final class Monitor {
        final String name;
        final boolean off;

        Monitor(String name, boolean off) {
            this.name = name;
            this.off = off;
        }
    }

    static final class State {
        final Level sink;
        final Level source;
        final int brightness;
        final List<Monitor> monitors = new ArrayList<>();
        final boolean camera;

        State(JSONObject o) {
            sink = new Level(o.optJSONObject("sink") == null ? new JSONObject() : o.optJSONObject("sink"));
            source = new Level(o.optJSONObject("source") == null ? new JSONObject() : o.optJSONObject("source"));
            JSONObject b = o.optJSONObject("brightness");
            brightness = b == null ? 0 : (int) Math.round(b.optDouble("pct", 0));
            JSONArray ms = o.optJSONArray("monitors");
            for (int i = 0; ms != null && i < ms.length(); i++) {
                JSONObject m = ms.optJSONObject(i);
                if (m != null && !m.optString("name", "").isEmpty()) monitors.add(new Monitor(m.optString("name"), m.optBoolean("disabled", false)));
            }
            camera = o.optBoolean("camera", false);
        }
    }

    static State parseState(String body) throws JSONException {
        return new State(new JSONObject(body));
    }

    static final class Lock {
        final boolean enabled;
        final boolean autoUnlock;
        final boolean present;
        final boolean locked;
        final int paired;
        /** Seconds off the WiFi before the PC locks; 0 when this pcnode does not say. */
        final int graceSecs;

        Lock(JSONObject o) {
            graceSecs = o.optInt("grace_secs", 0);
            enabled = o.optBoolean("enabled", false);
            autoUnlock = o.optBoolean("auto_unlock", false);
            present = o.optBoolean("present", false);
            locked = o.optBoolean("locked", false);
            JSONArray t = o.optJSONArray("targets");
            paired = t == null ? 0 : t.length();
        }
    }

    static Lock parseLock(String body) throws JSONException {
        return new Lock(new JSONObject(body));
    }

    /** "LOCKED \u00b7 phone away", the line the web's Lock card opens with. */
    static String lockLine(Lock l) {
        String where = l.enabled ? (l.present ? "phone on WiFi" : "phone away") : "proximity lock off";
        return (l.locked ? "LOCKED" : "Unlocked") + " \u00b7 " + where + (l.paired == 0 ? "" : " \u00b7 " + l.paired + (l.paired == 1 ? " phone paired" : " phones paired"));
    }

    /** The System card, from pcnode's /api/system summary; empty when the answer holds no CPU figure. */
    static List<String> systemLines(String body) throws JSONException {
        JSONObject s = new JSONObject(body);
        List<String> out = new ArrayList<>();
        JSONObject cpu = s.optJSONObject("cpu");
        JSONObject mem = s.optJSONObject("memory");
        if (cpu == null || mem == null) return out;
        out.add("CPU " + Math.round(cpu.optDouble("pct", 0)) + "% \u00b7 " + cpu.optInt("cores") + " cores");
        double swap = mem.optDouble("swap_total", 0);
        out.add("Memory " + gib(mem.optDouble("used", 0)) + " / " + gib(mem.optDouble("total", 0)) + " GiB"
            + (swap > 0 ? " \u00b7 swap " + gib(mem.optDouble("swap_used", 0)) + " / " + gib(swap) : ""));
        JSONObject hot = s.optJSONObject("hottest");
        if (hot != null) out.add("Hottest " + hot.optString("label") + " " + Math.round(hot.optDouble("celsius", 0)) + "\u00b0C");
        JSONObject bat = s.optJSONObject("battery");
        if (bat != null) out.add("Battery " + Math.round(bat.optDouble("pct", 0)) + "%" + (bat.optBoolean("charging", false) ? " charging" : ""));
        JSONObject net = s.optJSONObject("net");
        if (net != null) out.add(net.optString("iface") + " \u2193" + rate(net.optDouble("rx_bps", 0)) + " \u2191" + rate(net.optDouble("tx_bps", 0)));
        JSONObject why = s.optJSONObject("why");
        if (why != null) {
            if (!why.optString("headline", "").isEmpty()) out.add(why.optString("headline"));
            JSONArray fs = why.optJSONArray("findings");
            for (int i = 0; fs != null && i < fs.length(); i++) {
                JSONObject f = fs.optJSONObject(i);
                if (f == null) continue;
                String who = f.optString("who", "");
                String title = f.optString("title", "");
                out.add(title + (!who.isEmpty() && !who.equals(title) ? " (" + who + ")" : "") + ": " + f.optString("sentence", ""));
            }
        }
        return out;
    }

    /** A refusal came from the server (the proxy answers for a sidecar that is down); anything else means the server was not reached. */
    static String words(java.io.IOException e) {
        if (e instanceof NativeApi.Refusal) {
            return ((NativeApi.Refusal) e).status == 404 ? "This server has no PC panel. Start pcnode and set EM_PCNODE_URL." : e.getMessage();
        }
        return "Not reachable. " + (e.getMessage() == null ? "" : e.getMessage());
    }

    static String gib(double bytes) {
        return String.format(java.util.Locale.US, "%.1f", bytes / (1L << 30));
    }

    static String rate(double bps) {
        return bps >= 1048576 ? String.format(java.util.Locale.US, "%.1f MB/s", bps / 1048576) : Math.round(bps / 1024) + " KB/s";
    }

    static String volumeBody(String device, int pct) {
        return body("device", device, "pct", pct / 100.0);
    }

    static String muteBody(String device, boolean mute) {
        return body("device", device, "mute", mute);
    }

    static String brightnessBody(int pct) {
        return body("pct", pct);
    }

    static String displayBody(String name, boolean on) {
        return body("action", on ? "on" : "off", "name", name);
    }

    static String lockBody(String action) {
        return body("action", action);
    }

    static String lockFlagBody(String action, boolean value) {
        return body("action", action, "value", value);
    }

    /** The panel's "Lock after" box takes 15 to 600 s and pcnode clamps to the same; clamping here keeps the box showing what was saved. */
    static final int GRACE_MIN = 15;
    static final int GRACE_MAX = 600;

    /** The box's text as whole seconds within the panel's range; -1 when it holds no number. */
    static int graceSeconds(String typed) {
        String t = typed == null ? "" : typed.trim();
        if (t.isEmpty() || t.length() > 6 || !t.matches("\\d+")) return -1;
        return Math.max(GRACE_MIN, Math.min(GRACE_MAX, Integer.parseInt(t)));
    }

    static String graceBody(int secs) {
        return body("action", "grace", "grace_secs", secs);
    }

    static String micBody(int seconds) {
        return body("seconds", seconds);
    }

    private static String body(Object... pairs) {
        JSONObject o = new JSONObject();
        try {
            for (int i = 0; i < pairs.length; i += 2) o.put((String) pairs[i], pairs[i + 1]);
        } catch (JSONException impossible) {
            // keys are literals and the values are plain numbers, booleans and strings
        }
        return o.toString();
    }
}
