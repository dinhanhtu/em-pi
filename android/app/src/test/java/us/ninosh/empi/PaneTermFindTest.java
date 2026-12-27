package us.ninosh.empi;

import static org.junit.Assert.assertArrayEquals;
import static org.junit.Assert.assertEquals;

import org.junit.Test;

import java.util.List;

public class PaneTermFindTest {
    private static String joined(List<PaneTermFind.Piece> pieces, int hit) {
        StringBuilder b = new StringBuilder();
        for (PaneTermFind.Piece p : pieces) if (p.hit == hit) b.append('[').append(p.text).append(']');
        return b.toString();
    }

    @Test
    public void startsIgnoreCaseAndDoNotOverlap() {
        assertArrayEquals(new int[] {0, 2, 4}, PaneTermFind.starts("aAaAaA", "aA"));
        assertArrayEquals(new int[] {0, 4}, PaneTermFind.starts("Foo foo", "FO"));
        assertArrayEquals(new int[0], PaneTermFind.starts("abc", ""));
    }

    @Test
    public void startsFallBackToExactCompareWhenLowercasingChangesLength() {
        // U+0130 lowercases to two chars; offsets must stay those of the original text.
        assertArrayEquals(new int[] {1}, PaneTermFind.starts("\u0130x", "x"));
    }

    @Test
    public void stepWrapsAroundBothEnds() {
        assertEquals(0, PaneTermFind.step(2, 1, 3));
        assertEquals(2, PaneTermFind.step(0, -1, 3));
        assertEquals(0, PaneTermFind.step(0, 1, 0));
    }

    @Test
    public void currentDefaultsToTheLastMatchAndIsClamped() {
        assertEquals(4, PaneTermFind.current(-1, 5));
        assertEquals(2, PaneTermFind.current(9, 3));
        assertEquals(0, PaneTermFind.current(-1, 0));
    }

    @Test
    public void aMatchSpanningStyleRunsIsCutIntoPiecesAllMarked() {
        List<PaneTermAnsi.Span> spans = PaneTermAnsi.parse("ab\u001b[1mcd\u001b[0mef", false);
        int[] starts = PaneTermFind.starts("abcdef", "bcde");
        List<PaneTermFind.Piece> pieces = PaneTermFind.highlight(spans, starts, 4, 0);
        assertEquals("[b][cd][e]", joined(pieces, PaneTermFind.CURRENT));
        assertEquals("", joined(pieces, PaneTermFind.MATCH));
        assertEquals("[a][f]", joined(pieces, PaneTermFind.NONE));
        assertEquals(true, pieces.get(2).style.bold);
    }

    @Test
    public void onlyTheCurrentMatchIsDistinguished() {
        List<PaneTermAnsi.Span> spans = PaneTermAnsi.parse("ab ab ab", false);
        int[] starts = PaneTermFind.starts("ab ab ab", "ab");
        List<PaneTermFind.Piece> pieces = PaneTermFind.highlight(spans, starts, 2, 1);
        assertEquals("[ab]", joined(pieces, PaneTermFind.CURRENT));
        assertEquals("[ab][ab]", joined(pieces, PaneTermFind.MATCH));
        assertEquals("[ ][ ]", joined(pieces, PaneTermFind.NONE));
    }

    @Test
    public void noMatchesKeepsTheSpansWhole() {
        List<PaneTermAnsi.Span> spans = PaneTermAnsi.parse("x\u001b[1my", false);
        assertEquals(2, PaneTermFind.highlight(spans, new int[0], 0, 0).size());
    }

    @Test
    public void adjacentMatchesAcrossSpansAreEachMarked() {
        List<PaneTermAnsi.Span> spans = PaneTermAnsi.parse("a\u001b[1mab\u001b[0mb", false);
        List<PaneTermFind.Piece> pieces = PaneTermFind.highlight(spans, new int[] {0, 2}, 2, 1);
        assertEquals("[a][a]", joined(pieces, PaneTermFind.MATCH));
        assertEquals("[b][b]", joined(pieces, PaneTermFind.CURRENT));
    }
}
