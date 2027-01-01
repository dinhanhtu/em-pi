package us.ninosh.empi;

import java.util.ArrayList;
import java.util.List;
import java.util.regex.Pattern;

/**
 * Naming what the person did, without ever reading what they typed or what an agent printed (web usageLogic.ts): the labels the
 * usage log gets from the app are the ones the dashboard sends, so one list ranks both.
 */
final class UsageLogic {
    private static final int SHORT = 24;
    /** A word with a slash or dot is a path or file name. */
    private static final Pattern PATH_LIKE = Pattern.compile("[/\\\\@]|\\w\\.\\w|^\\.\\w");
    /** Only plain words (after an optional "+ ") and counts read as a label; a pane name, path or number-first counter is data. */
    private static final Pattern LABEL_TEXT = Pattern.compile("^(\\+ )?[A-Za-z][A-Za-z0-9 ']*[?\u2026]?$");
    /** Arrows and chevrons around a button's word: they say "back" or "open/closed" and would otherwise make the whole text read as data. */
    private static final Pattern EDGE_GLYPHS = Pattern.compile("^[\\s\u2039\u203a\u2190\u2192\u25b4\u25be\u25b2\u25bc\u25b8]+|[\\s\u2039\u203a\u2190\u2192\u25b4\u25be\u25b2\u25bc\u25b8]+$");
    private static final Pattern ID_SEGMENT = Pattern.compile("/[^/]*\\d[^/]*(?=/|$)");
    /** Answers the app asks for and handles itself (an agent that is busy, a pane or session that is gone): same list as the web's. */
    private static final Pattern EXPECTED = Pattern.compile("^(POST /api/panes/[^/]+/(detect-account|pin-account|compact|model) 409|POST /api/panes/[^/]+/remove 404|GET /api/panes/[^/]+/(session|screen|ghost|approval|account|console|console/badge|explorer/file) 404|GET /api/panes/[^/]+/(ask|account) 403|GET /api/sessions/[^/]+ 404|POST /api/gates/[^/]+/answer 409|POST /api/panes/[^/]+/approval 409|POST /api/panes/[^/]+/ask 410)$");

    private UsageLogic() {}

    /** What comes after a colon is data, and so is a word that looks like a path. */
    static String scrub(String label) {
        List<String> kept = new ArrayList<>();
        for (String w : label.split(":", 2)[0].trim().split("\\s+")) {
            if (!w.isEmpty() && !PATH_LIKE.matcher(w).find()) kept.add(w);
        }
        return String.join(" ", kept);
    }

    /** Text a person taps only to place a caret or select words, not a button or folding reply. */
    static boolean passiveText(boolean editText, boolean selectableText, boolean hasClickListener) {
        return editText || (selectableText && !hasClickListener);
    }

    /** A control's name: the label set on purpose, else its description, else its text when it reads as a label, else what kind of view it is. */
    static String tapLabel(String track, String description, String text, String kind) {
        if (track != null && !track.trim().isEmpty()) return cut(track.trim(), 60);
        String named = scrub(description == null ? "" : description);
        if (!named.isEmpty()) return cut(named, 60);
        String plain = text == null ? "" : EDGE_GLYPHS.matcher(text.replaceAll("\\s+", " ")).replaceAll("");
        if (!plain.isEmpty() && plain.length() <= SHORT && LABEL_TEXT.matcher(plain).matches()) return plain;
        return kind;
    }

    /** A request named by method and path with ids dropped, so one failing route counts as one thing. */
    static String apiLabel(String method, String url, int status) {
        String path = ID_SEGMENT.matcher(url.split("\\?", 2)[0]).replaceAll("/:id");
        return method.toUpperCase(java.util.Locale.ROOT) + " " + path + " " + status;
    }

    /** The tunnel's own error page, not the dashboard's JSON answer. */
    static boolean gatewayPage(int status, String contentType) {
        boolean gateway = (status >= 502 && status <= 504) || (status >= 521 && status <= 524) || status == 530;
        return gateway && (contentType == null || !contentType.contains("json"));
    }

    /** Whether a failed request says something about the app (a lapsed sign-in, the usage report itself and the expected refusals do not). */
    static boolean worthReporting(int status, String url, String method) {
        return status >= 400 && status != 401 && !url.startsWith("/api/usage") && !EXPECTED.matcher(apiLabel(method, url, status)).matches();
    }

    /** A crash's name, the screen it happened on and the build that crashed, in the 80 characters the log keeps: a phone not yet updated past a fix shows up as its old version, not as a new bug. */
    static String errorLabel(String name, String screen, String version) {
        String where = " in " + screen + " v" + version;
        String head = name.trim().replaceFirst("^Uncaught\\s+", "");
        if (head.isEmpty()) head = "crash";
        return cut(head, Math.max(0, 80 - where.length())) + where;
    }

    private static String cut(String s, int max) {
        return s.length() <= max ? s : s.substring(0, max);
    }

    /** The tunnel's 502-504 page means the dashboard was down, not that a route failed: only the first after a real answer is logged, as one outage. */
    static final class Outage {
        private boolean down;

        /** The label to log for this answer, or null. A 524 is the tunnel timing out one request, so it keeps its route. */
        synchronized String seen(int status, boolean gatewayPage, String route) {
            if (gatewayPage && status == 524 && !route.isEmpty()) return route;
            boolean first = gatewayPage && !down;
            down = gatewayPage;
            return first ? "Dashboard unreachable " + status : null;
        }
    }

    /** Three hits on one control within a second: it looks like the tap did nothing. */
    static final class RageTaps {
        private final List<Object> keys = new ArrayList<>();
        private final List<Long> times = new ArrayList<>();

        /** On a keyboard row a run of the same key is how a menu is walked or text deleted, so it never counts. */
        boolean hit(Object key, long now, boolean typing) {
            if (typing) return false;
            for (int i = keys.size() - 1; i >= 0; i--) {
                if (now - times.get(i) >= 1000 || keys.get(i) != key) {
                    keys.remove(i);
                    times.remove(i);
                }
            }
            keys.add(key);
            times.add(now);
            if (keys.size() < 3) return false;
            keys.clear();
            times.clear();
            return true;
        }
    }
}
