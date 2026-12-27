package us.ninosh.empi;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * A minimal SGR parser for the terminal screen (the web's ansi.ts): colours, bold, dim, underline, reverse. Cursor moves,
 * OSC and every other escape are dropped, so raw escapes never reach the text view. Colours are resolved to ARGB here
 * (0 means the terminal default) because the 16 base colours differ between the light and the dark theme.
 */
final class PaneTermAnsi {
    static final class Style {
        int fg;
        int bg;
        boolean bold;
        boolean dim;
        boolean underline;
        boolean reverse;

        private Style copy() {
            Style s = new Style();
            s.fg = fg;
            s.bg = bg;
            s.bold = bold;
            s.dim = dim;
            s.underline = underline;
            s.reverse = reverse;
            return s;
        }
    }

    static final class Span {
        final String text;
        final Style style;

        Span(String text, Style style) {
            this.text = text;
            this.style = style;
        }
    }

    private static final Pattern ESC = Pattern.compile("\u001b(?:\\[([0-9;:?]*)([@-~])|\\][^\u0007\u001b]*(?:\u0007|\u001b\\\\)|[ -/]+[0-~]|[@-Z\\\\-_])");

    // The web's --ansi-0..15 as {light, dark}.
    private static final int[][] BASE = {
        {0x24292f, 0x2e3440}, {0xcf222e, 0xff6b6b}, {0x1a7f4b, 0x4cc38a}, {0x9a6700, 0xf5a524},
        {0x1f6feb, 0x5b9dff}, {0x8250df, 0xc586f0}, {0x1b7c83, 0x4ec9d4}, {0x57606a, 0xd0d4dc},
        {0x6e7781, 0x5c6370}, {0xa40e26, 0xff8a8a}, {0x116329, 0x7be0ad}, {0x7d4e00, 0xffc857},
        {0x0969da, 0x8ab8ff}, {0x6639ba, 0xdba6f7}, {0x3192aa, 0x7bdde5}, {0x1d2129, 0xffffff},
    };

    private PaneTermAnsi() {}

    /** The terminal's default text colour (the web's --screen-fg). */
    static int screenFg(boolean dark) {
        return dark ? 0xFFD8DEE6 : 0xFF1A1A1A;
    }

    /** The terminal's background (the web's --screen-bg, translucent there) laid over the page. */
    static int screenBg(Palette p) {
        return p.dark ? Palette.mix(0xFF080B0F, p.bg, 0.78f) : Palette.mix(0xFFFAFBFC, p.bg, 0.84f);
    }

    static int color(int n, boolean dark) {
        if (n < 16) return 0xFF000000 | BASE[n][dark ? 1 : 0];
        if (n >= 232) {
            int v = 8 + (n - 232) * 10;
            return rgb(v, v, v);
        }
        int i = n - 16;
        return rgb(level(i / 36), level(i / 6 % 6), level(i % 6));
    }

    private static int level(int x) {
        return x == 0 ? 0 : 55 + x * 40;
    }

    private static int rgb(int r, int g, int b) {
        return 0xFF000000 | Math.min(255, r) << 16 | Math.min(255, g) << 8 | Math.min(255, b);
    }

    private static Style apply(Style style, int[] params, int from, boolean dark) {
        Style s = style.copy();
        for (int i = from; i < params.length; i++) {
            int p = params[i];
            if (p == 0) return apply(new Style(), params, i + 1, dark);
            if (p == 1) s.bold = true;
            else if (p == 2) s.dim = true;
            else if (p == 4) s.underline = true;
            else if (p == 7) s.reverse = true;
            else if (p == 22) s.bold = s.dim = false;
            else if (p == 24) s.underline = false;
            else if (p == 27) s.reverse = false;
            else if (p >= 30 && p <= 37) s.fg = color(p - 30, dark);
            else if (p >= 90 && p <= 97) s.fg = color(p - 90 + 8, dark);
            else if (p >= 40 && p <= 47) s.bg = color(p - 40, dark);
            else if (p >= 100 && p <= 107) s.bg = color(p - 100 + 8, dark);
            else if (p == 39) s.fg = 0;
            else if (p == 49) s.bg = 0;
            else if (p == 38 || p == 48) {
                int c = 0;
                if (i + 2 < params.length && params[i + 1] == 5) {
                    c = color(Math.min(255, params[i + 2]), dark);
                    i += 2;
                } else if (i + 4 < params.length && params[i + 1] == 2) {
                    c = rgb(params[i + 2], params[i + 3], params[i + 4]);
                    i += 4;
                }
                if (c != 0) {
                    if (p == 38) s.fg = c;
                    else s.bg = c;
                }
            }
        }
        return s;
    }

    /** A parameter that is not a plain number counts as 0, like an empty one, and huge ones are capped. */
    private static int[] params(String list) {
        String[] parts = list.split("[;:]", -1);
        int[] out = new int[parts.length];
        for (int i = 0; i < parts.length; i++) {
            String s = parts[i];
            boolean digits = !s.isEmpty();
            for (int k = 0; k < s.length() && digits; k++) digits = s.charAt(k) >= '0' && s.charAt(k) <= '9';
            out[i] = !digits ? 0 : s.length() > 6 ? 999999 : Integer.parseInt(s);
        }
        return out;
    }

    static List<Span> parse(String input, boolean dark) {
        List<Span> spans = new ArrayList<>();
        Style style = new Style();
        int last = 0;
        Matcher m = ESC.matcher(input);
        while (m.find()) {
            push(spans, input.substring(last, m.start()), style);
            last = m.end();
            if ("m".equals(m.group(2))) style = apply(style, params(m.group(1)), 0, dark);
        }
        push(spans, input.substring(last), style);
        return spans;
    }

    // An escape cut off by the end of the capture would otherwise leave its ESC byte in the text.
    private static void push(List<Span> spans, String text, Style style) {
        String clean = text.indexOf('\u001b') >= 0 ? text.replace("\u001b", "") : text;
        if (!clean.isEmpty()) spans.add(new Span(clean, style));
    }

    private static boolean blank(String s) {
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            if (!Character.isWhitespace(c) && !Character.isSpaceChar(c) && c != '\uFEFF') return false;
        }
        return true;
    }

    /**
     * A capture ends with the empty rows under the cursor (tmux returns the whole pane), so a shell that has only just
     * printed its prompt shows blank space and the prompt sits above the fold once the keyboard shortens the box.
     * Dropping those rows makes the last line the cursor line; a row of only colour codes is empty too.
     */
    static String trimBlankTail(String text) {
        String[] rows = text.split("\n", -1);
        int end = rows.length;
        while (end > 0 && rowBlank(rows[end - 1])) end--;
        return String.join("\n", Arrays.asList(rows).subList(0, end));
    }

    private static boolean rowBlank(String row) {
        for (Span s : parse(row, false)) if (!blank(s.text)) return false;
        return true;
    }
}
