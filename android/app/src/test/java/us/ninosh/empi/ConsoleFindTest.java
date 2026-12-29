package us.ninosh.empi;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

import java.util.List;

public class ConsoleFindTest {
    @Test
    public void onlyKeepsTheMatchingLinesAndTheirColour() {
        // the red span starts on line one and runs over line two, so it has to be cut at the break and keep its colour
        List<PaneTermAnsi.Span> spans = PaneTermAnsi.parse("a\n\u001b[31mError one\nplain\u001b[0m\nlast ERROR\n", true);
        List<PaneTermAnsi.Span> kept = ConsoleFind.keepLines(spans, "error");
        assertEquals("Error one\nlast ERROR\n", ConsoleFind.text(kept));
        assertEquals(PaneTermAnsi.parse("\u001b[31mx", true).get(0).style.fg, kept.get(0).style.fg);
    }

    @Test
    public void aLineWithoutALineBreakAtTheEndIsKept() {
        assertEquals("tail error", ConsoleFind.text(ConsoleFind.keepLines(PaneTermAnsi.parse("head\ntail error", false), "ERR")));
    }

    @Test
    public void theCurrentMatchCountsOverAllRunsFromTheTop() {
        int[] counts = {2, 0, 3};
        assertEquals("[0, -1, -1]", java.util.Arrays.toString(ConsoleFind.currents(counts, 0)));
        assertEquals("[1, -1, -1]", java.util.Arrays.toString(ConsoleFind.currents(counts, 1)));
        assertEquals("[-1, -1, 0]", java.util.Arrays.toString(ConsoleFind.currents(counts, 2)));
        // the last match is the default, as on the web
        assertEquals("[-1, -1, 2]", java.util.Arrays.toString(ConsoleFind.currents(counts, PaneTermFind.current(-1, 5))));
        assertEquals("[-1, -1]", java.util.Arrays.toString(ConsoleFind.currents(new int[] {0, 0}, 0)));
    }

    @Test
    public void noMatchLeavesNothing() {
        assertTrue(ConsoleFind.keepLines(PaneTermAnsi.parse("a\nb\n", false), "zzz").isEmpty());
    }
}
