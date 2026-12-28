package us.ninosh.empi;

import static us.ninosh.empi.YamlLines.end;
import static us.ninosh.empi.YamlLines.idle;
import static us.ninosh.empi.YamlLines.indent;
import static us.ninosh.empi.YamlLines.items;
import static us.ninosh.empi.YamlLines.lines;
import static us.ninosh.empi.YamlLines.own;
import static us.ninosh.empi.YamlLines.top;
import static us.ninosh.empi.YamlLines.unquote;
import static us.ninosh.empi.YamlLines.value;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

/**
 * Reads and rewrites the schedule and the per-step time limits of a routine file as text, so comments and layout survive
 * (the web's routineYaml.ts does the same through the yaml library, which the app has no copy of). It understands only the
 * shapes em routines use: a top-level schedule map and a top-level list of steps; anything else is left as it is.
 */
final class RoutineYaml {
    static final List<String> DAYS = Arrays.asList("mon", "tue", "wed", "thu", "fri", "sat", "sun");

    static final class Step {
        String id = "";
        /** A gate waits for a person: its limit sits under `gate:`. */
        boolean gate;
        String timeout = "";
    }

    static final class Form {
        List<String> days = new ArrayList<>();
        List<String> windows = new ArrayList<>();
        String repeat = "";
        List<Step> steps = new ArrayList<>();
    }

    private RoutineYaml() {}

    static Form read(String yaml) {
        List<String> lines = lines(yaml);
        Form f = new Form();
        int s = top(lines, "schedule");
        if (s >= 0) {
            f.days = list(lines, s, "days");
            f.windows = list(lines, s, "windows");
            List<String> repeat = list(lines, s, "repeat");
            f.repeat = repeat.isEmpty() ? "" : repeat.get(0);
        }
        for (int[] item : items(lines)) f.steps.add(step(lines, item));
        return f;
    }

    /** The text with the form's values written in; an empty value removes its key. Values that did not change keep their line as it was. */
    static String apply(String yaml, Form f) {
        Form was = read(yaml);
        List<String> lines = lines(yaml);
        for (Step st : f.steps) {
            Step old = null;
            for (Step w : was.steps) if (w.id.equals(st.id)) old = w;
            if (old == null || old.timeout.equals(st.timeout.trim())) continue;
            for (int[] item : items(lines)) {
                if (step(lines, item).id.equals(st.id)) {
                    setTimeout(lines, item, st.timeout.trim().replaceAll("[\\r\\n]+", " "));
                    break;
                }
            }
        }
        if (!f.days.equals(was.days)) setKey(lines, "days", f.days.isEmpty() ? null : "[" + String.join(", ", f.days) + "]");
        if (!f.windows.equals(was.windows)) {
            List<String> quoted = new ArrayList<>();
            for (String w : f.windows) quoted.add("\"" + w.replace("\"", "") + "\"");
            setKey(lines, "windows", quoted.isEmpty() ? null : "[" + String.join(", ", quoted) + "]");
        }
        if (!f.repeat.trim().equals(was.repeat)) setKey(lines, "repeat", f.repeat.trim().isEmpty() ? null : f.repeat.trim());
        return String.join("\n", lines);
    }

    /** A key's line and the block-list lines under it: [first, end), or null when the schedule has no such key. */
    private static int[] keySpan(List<String> lines, int block, String key) {
        int e = end(lines, block, 0);
        int col = -1;
        for (int i = block + 1; i < e; i++) {
            if (idle(lines.get(i))) continue;
            if (col < 0) col = indent(lines.get(i));
            if (indent(lines.get(i)) == col && lines.get(i).trim().matches("^" + key + ":(\\s.*)?$")) {
                int j = i + 1;
                while (j < e && (idle(lines.get(j)) ? false : lines.get(j).trim().startsWith("-") && indent(lines.get(j)) >= col)) j++;
                return new int[] {i, j, col};
            }
        }
        return null;
    }

    private static List<String> list(List<String> lines, int block, String key) {
        List<String> out = new ArrayList<>();
        int[] span = keySpan(lines, block, key);
        if (span == null) return out;
        String v = value(lines.get(span[0]).substring(lines.get(span[0]).indexOf(':') + 1));
        if (v.startsWith("[") && v.endsWith("]")) {
            for (String part : v.substring(1, v.length() - 1).split(",")) if (!unquote(part).isEmpty()) out.add(unquote(part));
        } else if (!v.isEmpty()) {
            out.add(unquote(v));
        } else {
            for (int i = span[0] + 1; i < span[1]; i++) out.add(unquote(value(lines.get(i).trim().substring(1))));
        }
        return out;
    }

    private static void setKey(List<String> lines, String key, String value) {
        int s = top(lines, "schedule");
        // `schedule: {…}` written inline is left to the file text
        if (s >= 0 && !value(lines.get(s).substring("schedule:".length())).isEmpty()) return;
        int[] span = s < 0 ? null : keySpan(lines, s, key);
        if (span != null) {
            for (int i = span[1] - 1; i >= span[0]; i--) lines.remove(i);
            if (value != null) lines.add(span[0], " ".repeat(span[2]) + key + ": " + value);
        } else if (value != null) {
            if (s < 0) {
                int steps = top(lines, "steps");
                lines.add(steps < 0 ? lines.size() : steps, "schedule:");
                s = steps < 0 ? lines.size() - 1 : steps;
            }
            int at = end(lines, s, 0);
            lines.add(at, "  " + key + ": " + value);
        }
        s = top(lines, "schedule");
        if (s >= 0 && keySpan(lines, s, "days") == null && keySpan(lines, s, "windows") == null && keySpan(lines, s, "repeat") == null && end(lines, s, 0) == s + 1) lines.remove(s);
    }

    private static Step step(List<String> lines, int[] item) {
        Step st = new Step();
        int id = own(lines, item, "id");
        if (id >= 0) st.id = unquote(value(lines.get(id).substring(lines.get(id).indexOf("id:") + 3)));
        int gate = own(lines, item, "gate");
        st.gate = gate >= 0 && value(lines.get(gate).substring(lines.get(gate).indexOf("gate:") + 5)).isEmpty();
        int t = timeoutLine(lines, item, st.gate, gate);
        if (t >= 0) st.timeout = unquote(value(lines.get(t).substring(lines.get(t).indexOf("timeout:") + 8)));
        return st;
    }

    private static int timeoutLine(List<String> lines, int[] item, boolean gate, int gateLine) {
        if (!gate) return own(lines, item, "timeout");
        int e = end(lines, gateLine, item[2]);
        int col = -1;
        for (int i = gateLine + 1; i < e; i++) {
            if (idle(lines.get(i))) continue;
            if (col < 0) col = indent(lines.get(i));
            if (indent(lines.get(i)) == col && lines.get(i).trim().startsWith("timeout:")) return i;
        }
        return -1;
    }

    private static void setTimeout(List<String> lines, int[] item, String value) {
        int gate = own(lines, item, "gate");
        boolean isGate = gate >= 0 && value(lines.get(gate).substring(lines.get(gate).indexOf("gate:") + 5)).isEmpty();
        int t = timeoutLine(lines, item, isGate, gate);
        if (t >= 0) {
            String l = lines.get(t);
            if (value.isEmpty()) {
                if (t != item[0]) lines.remove(t);
            } else {
                lines.set(t, l.substring(0, l.indexOf("timeout:")) + "timeout: " + value);
            }
            return;
        }
        if (value.isEmpty()) return;
        if (isGate) {
            int col = item[2] + 2;
            for (int i = gate + 1; i < item[1]; i++) {
                if (idle(lines.get(i))) continue;
                if (indent(lines.get(i)) > item[2]) col = indent(lines.get(i));
                break;
            }
            lines.add(gate + 1, " ".repeat(col) + "timeout: " + value);
            return;
        }
        int id = own(lines, item, "id");
        lines.add((id < 0 ? item[0] : id) + 1, " ".repeat(item[2]) + "timeout: " + value);
    }
}
