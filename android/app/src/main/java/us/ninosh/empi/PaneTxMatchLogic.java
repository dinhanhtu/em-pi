package us.ninosh.empi;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/** Where a searched word sits in a text, and which match to show after stepping (web match.ts). */
final class PaneTxMatchLogic {
    private PaneTxMatchLogic() {
    }

    /** Where `query` (any case) occurs in `text`, as {start, end} pairs. Empty for a blank query. */
    static List<int[]> offsets(String text, String query) {
        List<int[]> out = new ArrayList<>();
        String q = query == null ? "" : query.trim().toLowerCase(Locale.ROOT);
        String lower = text.toLowerCase(Locale.ROOT);
        // A few letters change length when lower-cased; offsets from the lower-cased copy would then not fit `text`.
        if (q.isEmpty() || lower.length() != text.length()) return out;
        for (int i = lower.indexOf(q); i >= 0; i = lower.indexOf(q, i + q.length())) out.add(new int[] {i, i + q.length()});
        return out;
    }

    /** The match to show after stepping `by` from `at` among `count`, wrapping at both ends; 0 when there is none. */
    static int step(int at, int by, int count) {
        return count == 0 ? 0 : (at + by + count) % count;
    }
}
