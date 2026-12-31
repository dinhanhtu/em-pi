package us.ninosh.empi;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** The runs inside one line of a reply: `code`, math, **bold**, *italic*, links and bare addresses (web/src/ui/Markdown.tsx inline), as plain data. */
final class PaneReplyInline {
    static final int BOLD = 1;
    static final int ITALIC = 2;
    static final int CODE = 4;
    static final int MATH = 8;
    /** A picture the reply names: `text` is its alt text and `url` its source, which is not a link. */
    static final int IMAGE = 16;

    /** `url` is set on a link; a tinted word (`$\textcolor{red}{words}$`) carries its colours as ARGB. */
    static class Run {
        final String text;
        final int flags;
        final String url;
        Integer color;
        Integer bg;
        Integer border;

        Run(String text, int flags, String url) {
            this.text = text;
            this.flags = flags;
            this.url = url;
        }
    }

    // A dollar sign next to a space or a digit is money; a span with no TeX in it ("$HOME/$PATH") is a shell variable.
    private static final String SINGLE_MATH = "\\$(?![\\s$])(?:[^$\\n\\\\]|\\\\.)+?(?<!\\s)\\$(?![\\d$])";
    private static final Pattern INLINE = Pattern.compile("(`[^`\\n]+`|\\$\\$(?:(?!\\$\\$)[^\\n])+\\$\\$|" + SINGLE_MATH + "|\\*\\*[^*\\n]+\\*\\*|<img\\s[^>]*>|!\\[[^\\]\\n]*\\]\\([^)\\s]+\\)|\\[[^\\]\\n]+\\]\\([^)\\s]+\\)|\\*[^*\\s][^*\\n]*\\*)");
    private static final Pattern MD_IMAGE = Pattern.compile("^!\\[([^\\]\\n]*)\\]\\(([^)\\s]+)\\)$");
    private static final Pattern IMG_TAG = Pattern.compile("^<img\\s[^>]*>$", Pattern.CASE_INSENSITIVE);
    private static final Pattern SCHEME = Pattern.compile("^[a-z][a-z0-9+.-]*:", Pattern.CASE_INSENSITIVE);
    private static final Pattern LINK = Pattern.compile("^\\[([^\\]]+)\\]\\((https?://[^)\\s]+)\\)$");
    private static final Pattern FILE_LINK = Pattern.compile("^\\[([^\\]]+)\\]\\((file://[^)\\s]+)\\)$");
    private static final Pattern WRAP = Pattern.compile("^\\\\(textcolor|colorbox|fcolorbox)\\{([a-zA-Z]+|#[0-9a-fA-F]{3,8})\\}(?:\\{([a-zA-Z]+|#[0-9a-fA-F]{3,8})\\})?\\{(.*)\\}$", Pattern.DOTALL);
    private static final Pattern URL = Pattern.compile("https?://[^\\s<>\"'`]+");
    private static final Map<String, Integer> NAMED = new HashMap<>();

    static {
        String[] names = {"black", "white", "red", "green", "blue", "yellow", "orange", "purple", "gray", "grey", "teal", "cyan", "magenta", "pink", "brown", "navy", "maroon", "olive", "lime"};
        int[] rgb = {0x000000, 0xffffff, 0xff0000, 0x008000, 0x0000ff, 0xffff00, 0xffa500, 0x800080, 0x808080, 0x808080, 0x008080, 0x00ffff, 0xff00ff, 0xffc0cb, 0xa52a2a, 0x000080, 0x800000, 0x808000, 0x00ff00};
        for (int i = 0; i < names.length; i++) NAMED.put(names[i], 0xff000000 | rgb[i]);
    }

    private PaneReplyInline() {}

    static List<Run> parse(String text) {
        List<Run> out = new ArrayList<>();
        parse(text, 0, out);
        return out;
    }

    private static void parse(String text, int flags, List<Run> out) {
        Matcher m = INLINE.matcher(text);
        int at = 0;
        while (m.find()) {
            if (m.start() > at) plain(text.substring(at, m.start()), flags, out);
            part(m.group(), flags, out);
            at = m.end();
        }
        if (at < text.length()) plain(text.substring(at), flags, out);
    }

    private static void part(String part, int flags, List<Run> out) {
        if (part.startsWith("`") && part.endsWith("`") && part.length() > 2) {
            out.add(new Run(part.substring(1, part.length() - 1), flags | CODE, null));
            return;
        }
        if (part.startsWith("$$") && part.endsWith("$$") && part.length() > 4) {
            String tex = part.substring(2, part.length() - 2).trim();
            if (!tex.isEmpty()) {
                out.add(new Run(tex, flags | MATH, null));
                return;
            }
        }
        Run image = image(part, flags);
        if (image != null) {
            out.add(image);
            return;
        }
        String tex = singleMath(part);
        if (tex != null) {
            Run tinted = tint(tex, flags);
            out.add(tinted != null ? tinted : new Run(tex.trim(), flags | MATH, null));
            return;
        }
        if (part.startsWith("**") && part.endsWith("**") && part.length() > 4) {
            parse(part.substring(2, part.length() - 2), flags | BOLD, out);
            return;
        }
        Matcher link = LINK.matcher(part);
        if (link.matches()) {
            out.add(new Run(link.group(1), flags, link.group(2)));
            return;
        }
        Matcher fileLink = FILE_LINK.matcher(part);
        if (fileLink.matches()) {
            // Show the link label as inline code instead of exposing a raw file:// URI on mobile.
            out.add(new Run(fileLink.group(1), flags | CODE, null));
            return;
        }
        if (part.length() > 2 && part.startsWith("*") && part.endsWith("*") && !part.startsWith("**")) {
            parse(part.substring(1, part.length() - 1), flags | ITALIC, out);
            return;
        }
        plain(part, flags, out);
    }

    /** The picture a reply writes as `<img src="..." alt="...">` or `![alt](src)` (web markdown.ts imageOf), or null for anything else. */
    static Run image(String part, int flags) {
        Matcher md = MD_IMAGE.matcher(part);
        if (md.matches()) return new Run(md.group(1), flags | IMAGE, md.group(2));
        if (!IMG_TAG.matcher(part).matches()) return null;
        String src = attribute(part, "src");
        String alt = attribute(part, "alt");
        return src == null || src.isEmpty() ? null : new Run(alt == null ? "" : alt, flags | IMAGE, src);
    }

    private static String attribute(String tag, String name) {
        Matcher m = Pattern.compile("\\s" + name + "\\s*=\\s*(?:\"([^\"]*)\"|'([^']*)')", Pattern.CASE_INSENSITIVE).matcher(tag);
        if (!m.find()) return null;
        return m.group(1) != null ? m.group(1) : m.group(2);
    }

    /** Whether a picture's source names a file on the host: a web address or any other scheme is not one, a file: address is. */
    static boolean isHostPath(String src) {
        return !SCHEME.matcher(src).find() || src.regionMatches(true, 0, "file:", 0, 5);
    }

    /** Inline `$...$` math is only math when it holds TeX. */
    static String singleMath(String part) {
        if (part.length() < 3 || !part.startsWith("$") || part.startsWith("$$") || !part.endsWith("$")) return null;
        String tex = part.substring(1, part.length() - 1);
        return Pattern.compile("[\\\\^_{=]").matcher(tex).find() ? tex : null;
    }

    /** Plain words wrapped only in \textcolor, \colorbox or \fcolorbox, as coloured text; null for real TeX or a colour that is not known. */
    static Run tint(String tex, int flags) {
        String text = tex.trim();
        Integer color = null;
        Integer bg = null;
        Integer border = null;
        for (int n = 0; n < 3; n++) {
            Matcher m = WRAP.matcher(text);
            if (!m.matches()) break;
            String cmd = m.group(1);
            if ("fcolorbox".equals(cmd) ? m.group(3) == null : m.group(3) != null) return null;
            Integer a = colorOf(m.group(2));
            Integer b = m.group(3) == null ? null : colorOf(m.group(3));
            if (a == null || m.group(3) != null && b == null) return null;
            if ("textcolor".equals(cmd)) color = color == null ? a : color;
            else if ("colorbox".equals(cmd)) bg = bg == null ? a : bg;
            else {
                border = border == null ? a : border;
                bg = bg == null ? b : bg;
            }
            text = m.group(4).trim();
        }
        if (text.isEmpty() || Pattern.compile("[\\\\^_{}=$]").matcher(text).find() || color == null && bg == null && border == null) return null;
        Run r = new Run(text, flags, null);
        r.color = color;
        r.bg = bg;
        r.border = border;
        return r;
    }

    /** A CSS colour (a few names, or #rgb, #rgba, #rrggbb, #rrggbbaa) as ARGB; null when it is none. */
    static Integer colorOf(String css) {
        if (!css.startsWith("#")) return NAMED.get(css.toLowerCase());
        String h = css.substring(1);
        if (h.length() == 3 || h.length() == 4) {
            StringBuilder s = new StringBuilder();
            for (char c : h.toCharArray()) s.append(c).append(c);
            h = s.toString();
        }
        if (h.length() != 6 && h.length() != 8) return null;
        long v = Long.parseLong(h, 16);
        return (int) (h.length() == 6 ? 0xff000000L | v : (v & 0xff) << 24 | v >> 8);
    }

    private static void plain(String text, int flags, List<Run> out) {
        Matcher m = URL.matcher(text);
        int at = 0;
        while (m.find()) {
            String url = m.group().replaceFirst("[.,;:!?'\\]]+$", "");
            while (url.endsWith(")") && count(url, ')') > count(url, '(')) url = url.substring(0, url.length() - 1).replaceFirst("[.,;:!?'\\]]+$", "");
            if (!url.matches("^https?://[^/?#]+.*")) continue;
            if (m.start() > at) out.add(new Run(text.substring(at, m.start()), flags, null));
            out.add(new Run(url, flags, url));
            at = m.start() + url.length();
        }
        if (at < text.length()) out.add(new Run(text.substring(at), flags, null));
    }

    private static int count(String s, char c) {
        int n = 0;
        for (int i = 0; i < s.length(); i++) if (s.charAt(i) == c) n++;
        return n;
    }
}
