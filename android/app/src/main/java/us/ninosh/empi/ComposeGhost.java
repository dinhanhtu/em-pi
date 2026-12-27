package us.ninosh.empi;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

/** The agent's suggested next message (the web's ghostSent.ts) and the inline completion from earlier messages (ghostList.ts). */
final class ComposeGhost {
    /** The agent keeps showing a suggestion for a moment after it is sent; only after this is the same text a new one. */
    static final long SENT_MS = 2 * 60_000L;

    private static final Map<String, String> SENT_BODY = new HashMap<>();
    private static final Map<String, Long> SENT_AT = new HashMap<>();

    private ComposeGhost() {}

    private static String body(String text) {
        return ComposeMode.split(text).body.trim();
    }

    static synchronized void markSent(String paneId, String text, long now) {
        SENT_BODY.put(paneId, body(text));
        SENT_AT.put(paneId, now);
    }

    static synchronized boolean wasSent(String paneId, String text, long now) {
        Long at = SENT_AT.get(paneId);
        return at != null && now - at < SENT_MS && body(text).equals(SENT_BODY.get(paneId));
    }

    /** The suggestion to offer: its note and closing note words are the person's to choose, so they are dropped. Null for none. */
    static String suggestion(String offered) {
        if (offered == null) return null;
        String plain = ComposeMode.split(offered).body.trim();
        return plain.isEmpty() ? null : plain;
    }

    /** The first name that continues `line` ignoring case, so `rea` completes to `README` (web ghostList.ts fromLists), or null. */
    static String completeName(List<String> names, String line) {
        if (line.isEmpty()) return null;
        for (String t : names) if (t.length() > line.length() && t.regionMatches(true, 0, line, 0, line.length()) && t.indexOf('\n') < 0) return t;
        return null;
    }

    /** The whole recent message that continues `line` (newest first), or null; a multi-line one cannot sit in a one-line ghost. */
    static String complete(List<String> recent, String line) {
        if (line.isEmpty()) return null;
        for (String t : recent) if (t.length() > line.length() && t.startsWith(line) && t.indexOf('\n') < 0) return t;
        return null;
    }
}
