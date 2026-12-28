package us.ninosh.empi;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

/** Line-level reading of a YAML text, shared by the routine editor's rewriting: indentation, blocks and the top-level steps list. */
final class YamlLines {
    private YamlLines() {}

    static List<String> lines(String yaml) {
        return new ArrayList<>(Arrays.asList(yaml.split("\n", -1)));
    }

    static int indent(String l) {
        int i = 0;
        while (i < l.length() && l.charAt(i) == ' ') i++;
        return i;
    }

    static boolean idle(String l) {
        String t = l.trim();
        return t.isEmpty() || t.startsWith("#");
    }

    static int top(List<String> lines, String key) {
        for (int i = 0; i < lines.size(); i++) if (lines.get(i).matches("^" + key + ":(\\s.*)?$")) return i;
        return -1;
    }

    /** The first line after `from` that is not part of the block (a line at or left of `col`). */
    static int end(List<String> lines, int from, int col) {
        int last = from;
        for (int i = from + 1; i < lines.size(); i++) {
            if (idle(lines.get(i))) continue;
            if (indent(lines.get(i)) <= col) break;
            last = i;
        }
        return last + 1;
    }

    static String value(String rest) {
        StringBuilder out = new StringBuilder();
        char quote = 0;
        for (int i = 0; i < rest.length(); i++) {
            char c = rest.charAt(i);
            if (quote != 0) {
                if (c == quote) quote = 0;
            } else if (c == '"' || c == '\'') {
                quote = c;
            } else if (c == '#' && (i == 0 || rest.charAt(i - 1) == ' ')) {
                break;
            }
            out.append(c);
        }
        return out.toString().trim();
    }

    static String unquote(String s) {
        s = s.trim();
        return s.length() >= 2 && (s.charAt(0) == '"' || s.charAt(0) == '\'') && s.charAt(s.length() - 1) == s.charAt(0) ? s.substring(1, s.length() - 1) : s;
    }

    /** [first line, end] of each entry of the top-level `steps:` list. */
    static List<int[]> items(List<String> lines) {
        List<int[]> out = new ArrayList<>();
        int s = top(lines, "steps");
        if (s < 0) return out;
        int e = end(lines, s, 0);
        int col = -1;
        for (int i = s + 1; i < e; i++) {
            String l = lines.get(i);
            if (idle(l) || !l.trim().startsWith("- ")) continue;
            if (col < 0) col = indent(l);
            if (indent(l) != col) continue;
            if (!out.isEmpty()) out.get(out.size() - 1)[1] = i;
            out.add(new int[] {i, e, col + 2});
        }
        return out;
    }

    /** The line of `key` among an item's own keys (the dash line counts from its key column), or -1. */
    static int own(List<String> lines, int[] item, String key) {
        for (int i = item[0]; i < item[1]; i++) {
            String l = lines.get(i);
            String body = i == item[0] ? (l.length() > item[2] ? l.substring(item[2]) : "") : indent(l) == item[2] ? l.substring(item[2]) : "";
            if (body.matches("^" + key + ":(\\s.*)?$")) return i;
        }
        return -1;
    }
}
