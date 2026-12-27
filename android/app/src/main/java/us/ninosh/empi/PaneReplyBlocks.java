package us.ninosh.empi;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * The block structure of an agent's reply, parsed to plain data (web/src/markdown.ts and ui/Markdown.tsx render): callouts
 * first, so one can hold a code fence, then the text between them cut on ``` into prose and code, prose into blocks.
 */
final class PaneReplyBlocks {
    enum Kind { HEADING, RULE, QUOTE, LIST, TABLE, MATH, PARA, CODE, CALLOUT }

    static final class Item {
        final int depth;
        final String marker;
        String text;

        Item(int depth, String marker, String text) {
            this.depth = depth;
            this.marker = marker;
            this.text = text;
        }
    }

    static final class Block {
        final Kind kind;
        int level;
        String text = "";
        String lang = "";
        /** A code fence with its closing line: one still being written is not drawn as a diagram. */
        boolean closed;
        String name = "";
        List<Item> items = new ArrayList<>();
        List<String> head = new ArrayList<>();
        List<String> align = new ArrayList<>();
        List<List<String>> rows = new ArrayList<>();
        List<Block> body = new ArrayList<>();

        Block(Kind kind) {
            this.kind = kind;
        }

        Block text(String t) {
            text = t;
            return this;
        }
    }

    private static final Pattern FENCE = Pattern.compile("^\\s*(```|~~~)");
    private static final Pattern CALLOUT = Pattern.compile("^(:{3,})(note|tip|important|warning|caution|insight)(?:[ \\t]+(.*?))?[ \\t]*$");

    private PaneReplyBlocks() {}

    static List<Block> parse(String text) {
        List<Block> out = new ArrayList<>();
        String[] lines = text.split("\n", -1);
        int from = 0;
        String fence = "";
        for (int i = 0; i < lines.length; i++) {
            Matcher f = FENCE.matcher(lines[i]);
            String mark = f.find() ? f.group(1) : "";
            if (!fence.isEmpty()) {
                if (mark.equals(fence)) fence = "";
                continue;
            }
            if (!mark.isEmpty()) {
                fence = mark;
                continue;
            }
            Matcher call = CALLOUT.matcher(lines[i]);
            if (!call.matches()) continue;
            int end = calloutEnd(lines, i, call.group(1).length());
            if (end < 0) continue; // still open (streaming): plain text until its closer arrives
            if (i > from) prose(String.join("\n", Arrays.copyOfRange(lines, from, i)), out);
            Block b = new Block(Kind.CALLOUT);
            b.name = call.group(2);
            String title = call.group(3) == null ? "" : call.group(3).trim();
            b.text = title.isEmpty() ? Character.toUpperCase(b.name.charAt(0)) + b.name.substring(1) : title;
            b.body = parse(String.join("\n", Arrays.copyOfRange(lines, i + 1, end)));
            out.add(b);
            from = end + 1;
            i = end;
        }
        if (from < lines.length) prose(String.join("\n", Arrays.copyOfRange(lines, from, lines.length)), out);
        return out;
    }

    /** The line that closes the callout opened at `from`, or -1; a `:::` inside a code fence does not close it. */
    private static int calloutEnd(String[] lines, int from, int colons) {
        Pattern close = Pattern.compile("^:{" + colons + ",}[ \\t]*$");
        String fence = "";
        for (int j = from + 1; j < lines.length; j++) {
            Matcher f = FENCE.matcher(lines[j]);
            String mark = f.find() ? f.group(1) : "";
            if (!fence.isEmpty()) {
                if (mark.equals(fence)) fence = "";
            } else if (!mark.isEmpty()) {
                fence = mark;
            } else if (close.matcher(lines[j]).matches()) {
                return j;
            }
        }
        return -1;
    }

    /** What a code block's Copy puts on the clipboard: the code without the newline that only closes the fence; null when there is nothing. */
    static String codeToCopy(String code) {
        String text = code.replaceFirst("\r?\n\\z", "");
        return text.trim().isEmpty() ? null : text;
    }

    /** Odd-numbered segments of a split on ``` are code (an unclosed fence counts as code). */
    private static void prose(String text, List<Block> out) {
        String[] segs = text.split("```", -1);
        for (int i = 0; i < segs.length; i++) {
            if (i % 2 == 0) {
                out.addAll(PaneReplyProse.blocks(segs[i]));
                continue;
            }
            int nl = segs[i].indexOf('\n');
            Block b = new Block(Kind.CODE);
            b.lang = nl < 0 ? segs[i].trim().toLowerCase() : segs[i].substring(0, nl).trim().split("\\s+")[0].toLowerCase();
            b.text = nl < 0 ? "" : segs[i].substring(nl + 1);
            b.closed = i < segs.length - 1;
            out.add(b);
        }
    }
}
