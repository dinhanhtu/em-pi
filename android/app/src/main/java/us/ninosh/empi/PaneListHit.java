package us.ninosh.empi;

import java.util.Locale;

/** Where a search word was found in text the card does not show (the web's searchHit): the excerpt a card prints under its text. */
final class PaneListHit {
    private static final int CONTEXT = 40;

    /** `where` is "reply" or "screen"; the word is `hit`, as typed in the text, with a line of text each side. */
    final String where;
    final String before;
    final String hit;
    final String after;

    private PaneListHit(String where, String before, String hit, String after) {
        this.where = where;
        this.before = before;
        this.hit = hit;
        this.after = after;
    }

    /** Null when every word shows on the card, or there is no search. */
    static PaneListHit find(PaneInfo p, String query) {
        String shown = PaneOrder.shown(p).toLowerCase(Locale.ROOT);
        String md = p.raw.isNull("lastReplyMd") ? "" : p.raw.optString("lastReplyMd", "");
        for (String word : query.toLowerCase(Locale.ROOT).trim().split("\\s+")) {
            if (word.isEmpty() || shown.contains(word)) continue;
            PaneListHit h = within("reply", md, word);
            if (h == null) h = within("screen", p.preview, word);
            if (h != null) return h;
        }
        return null;
    }

    private static PaneListHit within(String where, String text, String word) {
        String flat = text.replaceAll("\\s+", " ");
        String lower = flat.toLowerCase(Locale.ROOT);
        int at = lower.indexOf(word);
        // a text whose lower case has another length (some scripts) would put the hit at the wrong place
        if (at < 0 || flat.length() != lower.length()) return null;
        int end = at + word.length();
        int lead = Math.max(0, at - CONTEXT);
        int tail = Math.min(flat.length(), end + CONTEXT);
        return new PaneListHit(where, (lead > 0 ? "\u2026" : "") + flat.substring(lead, at), flat.substring(at, end), flat.substring(end, tail) + (tail < flat.length() ? "\u2026" : ""));
    }
}
