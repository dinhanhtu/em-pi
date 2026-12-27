package us.ninosh.empi;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** How the terminal text is sized and clipped (the web's logic.ts helpers screenCols, fitFont, colsFor, clipRules, bumpFont, scrollEnds). */
final class PaneTermSize {
    static final int MIN_BUMP = -2;
    static final int MAX_BUMP = 12;

    private static final double CHAR_EM = 0.6; // width of a monospace character in em
    private static final Pattern ANSI = Pattern.compile("\u001b\\[[0-9;:?]*[A-Za-z]");
    private static final String BOX = "\u2500\u2501\u2550\u254c\u254d\u2504\u2505\u2508\u2509";
    private static final Pattern RULE = Pattern.compile("^[\\s" + BOX + "_-]*[" + BOX + "][\\s" + BOX + "_-]*$", Pattern.UNICODE_CHARACTER_CLASS);

    private PaneTermSize() {}

    private static boolean space(int c) {
        return Character.isWhitespace(c) || Character.isSpaceChar(c) || c == 0xFEFF;
    }

    /** Widest line of a screen, in characters, without its colour codes. */
    static int cols(String text) {
        int cols = 0;
        for (String line : ANSI.matcher(text).replaceAll("").split("\n", -1)) {
            int end = line.length();
            while (end > 0 && space(line.charAt(end - 1))) end--;
            cols = Math.max(cols, line.codePointCount(0, end));
        }
        return cols;
    }

    /**
     * Font size (px, in half steps) at which `cols` characters fill `width` px, kept between `min` and `max`: a narrow
     * screen grows to fill the phone's width, a wide one shrinks, and at `min` it scrolls sideways (or wraps). Until the
     * width is measured it is the usual 12 px.
     */
    static float fit(double width, int cols, int min, int max) {
        if (cols <= 0 || width <= 0) return Math.min(max, Math.max(min, 12));
        return (float) Math.min(max, Math.max(min, Math.floor(width / (cols * CHAR_EM) * 2) / 2));
    }

    /** Characters of `size` px text that fit `width` px. */
    static int colsFor(double width, double size) {
        return width > 0 && size > 0 ? (int) Math.floor(width / (size * CHAR_EM)) : 0;
    }

    /**
     * A horizontal rule (a row of box-drawing lines) is as wide as the terminal, which wraps into several rows on a phone
     * and no longer looks like one line. Those rows are cut to `cols` characters; colour codes are kept, other rows are untouched.
     */
    static String clipRules(String text, int cols) {
        if (cols < 8) return text;
        String[] lines = text.split("\n", -1);
        for (int i = 0; i < lines.length; i++) lines[i] = clipRule(lines[i], cols);
        return String.join("\n", lines);
    }

    private static String clipRule(String line, int cols) {
        String plain = ANSI.matcher(line).replaceAll("");
        if (plain.codePointCount(0, plain.length()) <= cols || !RULE.matcher(plain).matches()) return line;
        StringBuilder out = new StringBuilder();
        Matcher m = ANSI.matcher(line);
        int[] left = {cols};
        int last = 0;
        while (m.find()) {
            cut(out, line.substring(last, m.start()), left);
            out.append(m.group());
            last = m.end();
        }
        cut(out, line.substring(last), left);
        return out.toString();
    }

    private static void cut(StringBuilder out, String part, int[] left) {
        int n = Math.min(left[0], part.codePointCount(0, part.length()));
        out.append(part, 0, part.offsetByCodePoints(0, n));
        left[0] -= n;
    }

    /** The screen's font size once the reader has asked for `bump` px more or less than the default; kept readable and at most 24 px. */
    static float bump(float base, int bump) {
        return Math.min(24, Math.max(6, base + Math.max(MIN_BUMP, Math.min(MAX_BUMP, bump))));
    }

    /** Within `edge` px of the top of a scrolled box (a box that does not overflow is at both ends). */
    static boolean atTop(int scrollTop, int edge) {
        return scrollTop < edge;
    }

    /** Within `edge` px of the bottom of a scrolled box. */
    static boolean atBottom(int scrollTop, int scrollHeight, int clientHeight, int edge) {
        return scrollHeight - scrollTop - clientHeight < edge;
    }
}
