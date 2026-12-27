package us.ninosh.empi;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/** Searching the text of a terminal screen: where the matches are, and the screen's coloured spans cut at their edges (the web's find.ts). */
final class PaneTermFind {
    static final int NONE = 0;
    static final int MATCH = 1;
    static final int CURRENT = 2;

    static final class Piece {
        final String text;
        final PaneTermAnsi.Style style;
        final int hit;

        Piece(String text, PaneTermAnsi.Style style, int hit) {
            this.text = text;
            this.style = style;
            this.hit = hit;
        }
    }

    private PaneTermFind() {}

    /** Start offsets of the non-overlapping matches of `query` in `text`, ignoring case. */
    static int[] starts(String text, String query) {
        if (query.isEmpty()) return new int[0];
        String lower = text.toLowerCase(Locale.ROOT);
        // Lowercasing can change the length of rare characters, which would shift every offset: then compare exactly.
        boolean same = lower.length() == text.length();
        String hay = same ? lower : text;
        String needle = same ? query.toLowerCase(Locale.ROOT) : query;
        if (needle.isEmpty()) return new int[0];
        List<Integer> found = new ArrayList<>();
        for (int at = hay.indexOf(needle); at != -1; at = hay.indexOf(needle, at + needle.length())) found.add(at);
        int[] out = new int[found.size()];
        for (int i = 0; i < out.length; i++) out[i] = found.get(i);
        return out;
    }

    /** The match to show once the reader steps by `by` (1 or -1) from `current`, wrapping round at both ends. */
    static int step(int current, int by, int count) {
        return count == 0 ? 0 : ((current + by) % count + count) % count;
    }

    /** `at` is the chosen match, or -1 for the last one, which is where the latest output is. */
    static int current(int at, int count) {
        return count == 0 ? 0 : at < 0 ? count - 1 : Math.min(at, count - 1);
    }

    /** The spans cut where a match begins or ends, each piece saying whether it is inside a match, and inside the `current` one. */
    static List<Piece> highlight(List<PaneTermAnsi.Span> spans, int[] starts, int length, int current) {
        List<Piece> out = new ArrayList<>();
        if (starts.length == 0 || length == 0) {
            for (PaneTermAnsi.Span s : spans) out.add(new Piece(s.text, s.style, NONE));
            return out;
        }
        int offset = 0;
        int m = 0; // first match that may still reach this span
        for (PaneTermAnsi.Span span : spans) {
            int end = offset + span.text.length();
            while (m < starts.length && starts[m] + length <= offset) m++;
            int at = offset;
            int k = m;
            while (at < end) {
                int s = k < starts.length ? starts[k] : Integer.MAX_VALUE;
                if (s >= end) {
                    out.add(new Piece(span.text.substring(at - offset), span.style, NONE));
                    break;
                }
                if (s > at) {
                    out.add(new Piece(span.text.substring(at - offset, s - offset), span.style, NONE));
                    at = s;
                }
                int stop = Math.min(end, s + length);
                out.add(new Piece(span.text.substring(at - offset, stop - offset), span.style, k == current ? CURRENT : MATCH));
                at = stop;
                if (stop == s + length) k++;
            }
            offset = end;
        }
        return out;
    }
}
