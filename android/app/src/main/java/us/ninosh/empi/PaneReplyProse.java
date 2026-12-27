package us.ninosh.empi;

import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import us.ninosh.empi.PaneReplyBlocks.Block;
import us.ninosh.empi.PaneReplyBlocks.Item;
import us.ninosh.empi.PaneReplyBlocks.Kind;

/** The prose between code fences as blocks: headings, rules, quotes, lists, tables, math and paragraphs (web/src/markdown.ts parseBlocks). */
final class PaneReplyProse {
    private static final Pattern HEADING = Pattern.compile("^\\s{0,3}(#{1,6})\\s+(.+?)\\s*#*\\s*$");
    private static final Pattern RULE = Pattern.compile("^\\s{0,3}([-*_])(\\s*\\1){2,}\\s*$");
    private static final Pattern ITEM = Pattern.compile("^(\\s*)([-*+]|\\d{1,3}[.)])\\s+(.*)$");
    private static final Pattern DIVIDER = Pattern.compile("^\\s*\\|?\\s*:?-{1,}:?\\s*(\\|\\s*:?-{1,}:?\\s*)*\\|?\\s*$");
    private static final Pattern QUOTE = Pattern.compile("^\\s{0,3}>");

    private PaneReplyProse() {}

    /** The cells of a table row; a `\|` stays inside its cell, and the outer pipes are optional. */
    static List<String> cells(String line) {
        String s = line.trim().replaceFirst("^\\|", "").replaceFirst("(?<!\\\\)\\|$", "");
        List<String> out = new ArrayList<>();
        for (String c : s.split("(?<!\\\\)\\|", -1)) out.add(c.replace("\\|", "|").trim());
        return out;
    }

    private static boolean isDivider(String line) {
        return line.contains("-") && line.contains("|") && DIVIDER.matcher(line).matches();
    }

    private static String alignOf(String cell) {
        boolean l = cell.startsWith(":");
        boolean r = cell.endsWith(":");
        return l && r ? "center" : r ? "right" : l ? "left" : "";
    }

    static List<Block> blocks(String text) {
        String[] lines = text.split("\n", -1);
        List<Block> out = new ArrayList<>();
        List<String> para = new ArrayList<>();
        for (int i = 0; i < lines.length; i++) {
            String line = lines[i];
            if (line.trim().isEmpty()) {
                flush(para, out);
                continue;
            }
            Matcher h = HEADING.matcher(line);
            if (h.matches()) {
                flush(para, out);
                Block b = new Block(Kind.HEADING).text(h.group(2));
                b.level = h.group(1).length();
                out.add(b);
                continue;
            }
            if (RULE.matcher(line).matches()) {
                flush(para, out);
                out.add(new Block(Kind.RULE));
                continue;
            }
            int mathEnd = math(lines, i, para, out);
            if (mathEnd >= 0) {
                i = mathEnd;
                continue;
            }
            if (QUOTE.matcher(line).find()) {
                flush(para, out);
                List<String> quoted = new ArrayList<>();
                for (; i < lines.length && QUOTE.matcher(lines[i]).find(); i++) quoted.add(lines[i].replaceFirst("^\\s{0,3}>\\s?", ""));
                i--;
                out.add(new Block(Kind.QUOTE).text(String.join("\n", quoted)));
                continue;
            }
            if (line.contains("|") && i + 1 < lines.length && isDivider(lines[i + 1])) {
                flush(para, out);
                Block t = new Block(Kind.TABLE);
                t.head = cells(line);
                for (String c : cells(lines[i + 1])) t.align.add(alignOf(c));
                for (i += 2; i < lines.length && lines[i].contains("|") && !lines[i].trim().isEmpty(); i++) t.rows.add(cells(lines[i]));
                i--;
                out.add(t);
                continue;
            }
            if (ITEM.matcher(line).matches()) {
                flush(para, out);
                i = list(lines, i, out);
                continue;
            }
            para.add(line);
        }
        flush(para, out);
        return out;
    }

    private static void flush(List<String> para, List<Block> out) {
        if (!para.isEmpty()) out.add(new Block(Kind.PARA).text(String.join("\n", para)));
        para.clear();
    }

    /** `$$ tex $$` on one line, or over several lines; the line index it ends on, or -1 when line `i` opens none. */
    private static int math(String[] lines, int i, List<String> para, List<Block> out) {
        String trim = lines[i].trim();
        if (!trim.startsWith("$$")) return -1;
        String rest = trim.substring(2);
        if (trim.length() > 4 && trim.endsWith("$$") && !trim.substring(2, trim.length() - 2).contains("$$")) {
            String inner = trim.substring(2, trim.length() - 2).trim();
            if (inner.isEmpty()) return -1;
            flush(para, out);
            out.add(new Block(Kind.MATH).text(inner));
            return i;
        }
        if (rest.contains("$$")) return -1;
        List<String> body = new ArrayList<>();
        if (!rest.isEmpty()) body.add(rest);
        int end = -1;
        for (int j = i + 1; j < lines.length; j++) {
            String ctrim = lines[j].trim();
            if (ctrim.endsWith("$$") && !ctrim.substring(0, ctrim.length() - 2).contains("$$")) {
                String tail = ctrim.substring(0, ctrim.length() - 2).trim();
                if (!tail.isEmpty()) body.add(tail);
                end = j;
                break;
            }
            body.add(lines[j]);
        }
        String tex = String.join("\n", body).trim();
        if (end < 0 || tex.isEmpty()) return -1;
        flush(para, out);
        out.add(new Block(Kind.MATH).text(tex));
        return end;
    }

    /** The run of list items starting at `i`; the index of its last line. */
    private static int list(String[] lines, int i, List<Block> out) {
        Block b = new Block(Kind.LIST);
        for (; i < lines.length; i++) {
            Matcher m = ITEM.matcher(lines[i]);
            if (m.matches()) {
                String marker = m.group(2).matches(".*\\d.*") ? m.group(2) : "\u2022";
                b.items.add(new Item(Math.min(3, m.group(1).replace("\t", "  ").length() / 2), marker, m.group(3)));
            } else if (lines[i].matches("^\\s+\\S.*") && !b.items.isEmpty() && !HEADING.matcher(lines[i]).matches()) {
                b.items.get(b.items.size() - 1).text += "\n" + lines[i].trim(); // a wrapped item
            } else {
                break;
            }
        }
        out.add(b);
        return i - 1;
    }
}
