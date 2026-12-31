package us.ninosh.empi;

import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Turns a project path a reply names into a tap that opens it in the pane's Explorer (web pathLogic.ts; an absolute path stays text, as there is no project root to test it against here). */
final class PathLogic {
    private PathLogic() {}

    /** A bare file name (no folder) is only taken for a path with one of these endings, so `e.g.` or `example.com` stay text. */
    private static final String EXTENSIONS = "ts|tsx|js|jsx|mjs|json|md|java|kt|kts|css|html|rs|py|sh|ya?ml|toml|xml|txt|lock|apk|png|jpe?g|svg|log";
    private static final Pattern BARE_EXT = Pattern.compile("\\.(?:" + EXTENSIONS + ")$", Pattern.CASE_INSENSITIVE);
    private static final Pattern SEGMENT = Pattern.compile("^[\\w@+.-]+$");
    private static final Pattern LINE = Pattern.compile(":\\d+(?::\\d+)?$");
    // A folder path, or a bare file name with a known ending, standing apart from other words and not part of a URL or an e-mail address.
    private static final Pattern IN_TEXT = Pattern.compile(
        "(?<![\\w/.:@+-])(?:\\.?/)?(?:[\\w@+.-]+(?:/[\\w@+.-]+)+/?|[\\w+-][\\w+.-]*\\.(?:" + EXTENSIONS + "))(?::\\d+(?::\\d+)?)?(?![\\w@/-])",
        Pattern.CASE_INSENSITIVE);
    private static final Pattern ENDS_LIKE_PATH = Pattern.compile("(?:^|/)[^/]*\\.[A-Za-z]\\w{0,7}(?::\\d+(?::\\d+)?)?$|/$");
    private static final Pattern TRAILING_STOPS = Pattern.compile("[.,;]+$");

    /** Relative to the project root. */
    static final class CodePath {
        final String path;
        final boolean dir;

        CodePath(String path, boolean dir) {
            this.path = path;
            this.dir = dir;
        }
    }

    /** `text[start, end)` of a prose run that names `path`. */
    static final class Part {
        final int start;
        final int end;
        final CodePath path;

        Part(int start, int end, CodePath path) {
            this.start = start;
            this.end = end;
            this.path = path;
        }
    }

    /** The path an inline `code` span names, or null. A trailing `:12` or `:12:3` is a line, dropped. */
    static CodePath ofCode(String code) {
        String s = LINE.matcher(code.trim().replaceFirst("^\\./", "")).replaceFirst("");
        boolean dir = s.endsWith("/");
        if (dir) s = s.substring(0, s.length() - 1);
        if (s.isEmpty() || s.length() > 300 || s.startsWith("/")) return null;
        String[] parts = s.split("/", -1);
        for (String part : parts) {
            if (!SEGMENT.matcher(part).matches() || part.equals(".") || part.equals("..")) return null;
        }
        if (parts.length == 1 && (dir || !BARE_EXT.matcher(s).find())) return null;
        // A last segment with no dot and no trailing slash is as likely a command or a flag value as a file.
        if (!dir && !parts[parts.length - 1].contains(".")) return null;
        return new CodePath(s, dir);
    }

    /** The project paths in prose. A path in prose must end in a real extension (`.ts`, not `.5`), or in `/`, so "and/or" and "1/2.5" stay words. */
    static List<Part> inText(String text) {
        List<Part> out = new ArrayList<>();
        Matcher m = IN_TEXT.matcher(text);
        while (m.find()) {
            // a full stop that ends the sentence is not part of the path
            String trimmed = TRAILING_STOPS.matcher(m.group()).replaceFirst("");
            CodePath path = ENDS_LIKE_PATH.matcher(trimmed).find() ? ofCode(trimmed) : null;
            if (path != null) out.add(new Part(m.start(), m.start() + trimmed.length(), path));
        }
        return out;
    }
}
