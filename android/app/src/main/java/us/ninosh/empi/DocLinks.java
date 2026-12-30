package us.ninosh.empi;

import android.graphics.Color;
import android.text.TextPaint;
import android.text.style.ClickableSpan;
import android.view.View;

import java.io.UnsupportedEncodingException;
import java.net.URLDecoder;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** The relative links of a project file read as a page (web markdown.ts resolveDocLink / anchorOf / outline, Markdown.tsx FILE_LINK). */
final class DocLinks {
    private DocLinks() {}

    /** Where a tap on such a link goes: another project file (`open`, at an anchor or its top) or a heading of this one (`jump`). */
    interface Target {
        /** The project file the link names, or null when it is not one of the listed Markdown files. */
        String resolve(String href);

        void open(String path, String anchor);

        void jump(String anchor);
    }

    /** A link whose target is a path or an `#anchor`, not a web address; `text` is its label. */
    static final class Run extends PaneReplyInline.Run {
        final String href;

        Run(String label, int flags, String href) {
            super(label, flags, null);
            this.href = href;
        }
    }

    private static final Pattern FILE_LINK = Pattern.compile("^\\[([^\\]]+)\\]\\(([^)\\s]+)\\)$");
    private static final Pattern SCHEME = Pattern.compile("^[a-z][a-z0-9+.-]*:", Pattern.CASE_INSENSITIVE);

    /** The runs with every `[label](path)` the inline parser left as typed turned into a link run; code, math and pictures stay. */
    static List<PaneReplyInline.Run> mark(List<PaneReplyInline.Run> runs) {
        List<PaneReplyInline.Run> out = new ArrayList<>(runs.size());
        int skip = PaneReplyInline.CODE | PaneReplyInline.MATH | PaneReplyInline.IMAGE;
        for (PaneReplyInline.Run r : runs) {
            Matcher m = r.url == null && (r.flags & skip) == 0 ? FILE_LINK.matcher(r.text) : null;
            out.add(m != null && m.matches() ? new Run(m.group(1), r.flags, m.group(2)) : r);
        }
        return out;
    }

    /** The span for a link run, or null when it names a file that is not listed: the label then reads as plain text, as on the web. */
    static ClickableSpan span(Run r, Target t, int color) {
        String anchor = anchorOf(r.href);
        String path = r.href.startsWith("#") ? "" : t.resolve(r.href);
        if (path == null) return null;
        return new ClickableSpan() {
            @Override
            public void onClick(View v) {
                if (path.isEmpty()) t.jump(anchor);
                else t.open(path, anchor);
            }

            @Override
            public void updateDrawState(TextPaint ds) {
                ds.setColor(color);
                ds.setUnderlineText(true);
                ds.bgColor = Color.TRANSPARENT;
            }
        };
    }

    /** The project file a relative link points at, or null when it is not one of `docs` (a URL, an anchor, a file git does not list). */
    static String resolve(String from, String href, List<String> docs) {
        if (SCHEME.matcher(href).find() || href.startsWith("//")) return null;
        String target = decode(href.replaceFirst("[?#].*$", ""));
        if (target == null || target.isEmpty()) return null;
        List<String> parts = new ArrayList<>();
        if (!target.startsWith("/")) {
            String[] dirs = from.split("/");
            for (int i = 0; i < dirs.length - 1; i++) parts.add(dirs[i]);
        }
        for (String seg : target.split("/")) {
            if (seg.isEmpty() || seg.equals(".")) continue;
            if (!seg.equals("..")) parts.add(seg);
            else if (parts.isEmpty()) return null;
            else parts.remove(parts.size() - 1);
        }
        String path = String.join("/", parts);
        return docs.contains(path) ? path : null;
    }

    /** The `#anchor` of a link, decoded and lowercased, or "" when it has none. */
    static String anchorOf(String href) {
        int i = href.indexOf('#');
        String a = i < 0 ? null : decode(href.substring(i + 1));
        return a == null ? "" : a.toLowerCase(Locale.ROOT);
    }

    /** The GitHub-style anchor of each heading in order; a repeat gets -1, -2. */
    static List<String> slugs(List<String> headings) {
        Map<String, Integer> seen = new HashMap<>();
        List<String> out = new ArrayList<>();
        for (String h : headings) {
            String base = h.toLowerCase(Locale.ROOT).replaceAll("[^\\p{L}\\p{N}_\\s-]", "").trim().replaceAll("(?U)\\s", "-");
            int n = seen.containsKey(base) ? seen.get(base) : 0;
            seen.put(base, n + 1);
            out.add(n > 0 ? base + "-" + n : base);
        }
        return out;
    }

    private static String decode(String s) {
        try {
            return URLDecoder.decode(s.replace("+", "%2B"), "UTF-8");
        } catch (IllegalArgumentException | UnsupportedEncodingException e) {
            return null;
        }
    }
}
