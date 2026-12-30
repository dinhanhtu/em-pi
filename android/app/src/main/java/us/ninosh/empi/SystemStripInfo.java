package us.ninosh.empi;

import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/** GET /api/system as the strip reads it (SystemInfo in web/src/types.ts) with the web's one-line figures and tones. */
final class SystemStripInfo {
    static final class Part {
        /** "battery", "cpu", "ram" or "disk". */
        final String key;
        final String text;
        /** 0 ok, 1 warn, 2 bad. */
        final int tone;

        Part(String key, String text, int tone) {
            this.key = key;
            this.text = text;
            this.tone = tone;
        }
    }

    final JSONObject battery;
    final JSONObject cpu;
    final JSONObject memory;
    final JSONObject disk;
    /** "tmux" or "pty": the pty one means the panes live inside the dashboard process. */
    final String paneBackend;

    private SystemStripInfo(JSONObject o) {
        battery = o.optJSONObject("battery");
        cpu = o.optJSONObject("cpu");
        memory = o.optJSONObject("memory");
        disk = o.optJSONObject("disk");
        JSONObject panes = o.optJSONObject("panes");
        paneBackend = panes == null || panes.isNull("backend") ? null : panes.optString("backend", null);
    }

    static SystemStripInfo parse(String json) throws JSONException {
        return new SystemStripInfo(new JSONObject(json));
    }

    /** A host with no sensor at all shows no strip. */
    boolean empty() {
        return battery == null && cpu == null && memory == null && disk == null;
    }

    /** 0 ok, 1 warn, 2 bad: what is left of a quota (quotaTone). */
    static int tone(double remaining) {
        return remaining >= 40 ? 0 : remaining >= 15 ? 1 : 2;
    }

    /** "5 GB" style size: whole GB from 100, one decimal from 1, else MB. */
    static String bytesLabel(double n) {
        double gb = n / (1024.0 * 1024 * 1024);
        if (gb >= 100) return Math.round(gb) + " GB";
        if (gb >= 1) return String.format(Locale.ROOT, "%.1f GB", gb);
        return Math.round(n / (1024.0 * 1024)) + " MB";
    }

    /** Compact size for the bottom status strip: "120G", "54.5G", "512M". */
    static String compactBytes(double n) {
        double gb = n / (1024.0 * 1024 * 1024);
        if (gb >= 100) return Math.round(gb) + "G";
        if (gb >= 1) return (Math.abs(gb - Math.rint(gb)) < 0.05 ? String.valueOf(Math.round(gb)) : String.format(Locale.ROOT, "%.1f", gb)) + "G";
        return Math.round(n / (1024.0 * 1024)) + "M";
    }

    static String minutesLabel(long min) {
        return min >= 60 ? (min / 60) + "h " + (min % 60) + "m" : min + "m";
    }

    /** A number as JavaScript prints it: 62 for 62.0. */
    static String num(double v) {
        return v == Math.rint(v) ? String.valueOf((long) v) : String.valueOf(v);
    }

    double ramUsedPct() {
        return memory == null ? 0 : memory.optDouble("usedBytes") / memory.optDouble("totalBytes") * 100;
    }

    double diskFreePct() {
        return disk == null ? 0 : disk.optDouble("freeBytes") / disk.optDouble("totalBytes") * 100;
    }

    /** The host's figures for the strip's closed line. A battery that charges or is full never reads as low. */
    List<Part> parts() {
        List<Part> out = new ArrayList<>();
        if (battery != null) {
            double pct = battery.optDouble("percent");
            out.add(new Part("battery", "battery " + num(pct) + "%", !"Discharging".equals(battery.optString("status")) ? 0 : tone(pct)));
        }
        if (cpu != null) {
            double pct = cpu.optDouble("percent");
            out.add(new Part("cpu", "CPU " + num(pct) + "%", tone(100 - pct)));
        }
        if (memory != null) {
            double used = ramUsedPct();
            out.add(new Part("ram", "RAM " + Math.round(used) + "%", tone(100 - used)));
        }
        if (disk != null) out.add(new Part("disk", "disk " + bytesLabel(disk.optDouble("freeBytes")) + " free", tone(diskFreePct())));
        return out;
    }

    /** Compact severity-sorted figures for the bottom strip: bad -> warn -> ok, stable Bat, CPU, RAM, Disk. */
    List<Part> compactParts() {
        List<Part> out = new ArrayList<>();
        if (battery != null) {
            double pct = battery.optDouble("percent");
            out.add(new Part("battery", "Bat " + num(pct) + "%", !"Discharging".equals(battery.optString("status")) ? 0 : tone(pct)));
        }
        if (cpu != null) {
            double pct = cpu.optDouble("percent");
            out.add(new Part("cpu", "CPU " + num(pct) + "%", tone(100 - pct)));
        }
        if (memory != null) {
            double used = ramUsedPct();
            out.add(new Part("ram", "RAM " + Math.round(used) + "%", tone(100 - used)));
        }
        if (disk != null) {
            out.add(new Part("disk", compactBytes(disk.optDouble("freeBytes")), tone(diskFreePct())));
        }
        out.sort((a, b) -> Integer.compare(b.tone, a.tone));
        return out;
    }
}
