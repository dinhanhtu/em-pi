package us.ninosh.empi;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

import java.util.List;

public class PaneTermAnsiTest {
    private static String plain(List<PaneTermAnsi.Span> spans) {
        StringBuilder b = new StringBuilder();
        for (PaneTermAnsi.Span s : spans) b.append(s.text);
        return b.toString();
    }

    @Test
    public void colourCodesAreStrippedAndStyleFollowsThem() {
        List<PaneTermAnsi.Span> spans = PaneTermAnsi.parse("a\u001b[1;31mb\u001b[0mc", true);
        assertEquals("abc", plain(spans));
        assertEquals(3, spans.size());
        assertFalse(spans.get(0).style.bold);
        assertTrue(spans.get(1).style.bold);
        assertEquals(PaneTermAnsi.color(1, true), spans.get(1).style.fg);
        assertEquals(0, spans.get(2).style.fg);
        assertFalse(spans.get(2).style.bold);
    }

    @Test
    public void baseColoursDifferByTheme() {
        assertEquals(0xFFCF222E, PaneTermAnsi.parse("\u001b[31mx", false).get(0).style.fg);
        assertEquals(0xFFFF6B6B, PaneTermAnsi.parse("\u001b[31mx", true).get(0).style.fg);
        assertEquals(PaneTermAnsi.color(9, false), PaneTermAnsi.parse("\u001b[91mx", false).get(0).style.fg);
        assertEquals(PaneTermAnsi.color(12, false), PaneTermAnsi.parse("\u001b[104mx", false).get(0).style.bg);
    }

    @Test
    public void the256ColourCubeAndGreyRamp() {
        assertEquals(0xFF00AF00, PaneTermAnsi.parse("\u001b[38;5;34mx", true).get(0).style.fg);
        assertEquals(0xFF080808, PaneTermAnsi.parse("\u001b[48;5;232mx", true).get(0).style.bg);
        assertEquals(0xFFEEEEEE, PaneTermAnsi.parse("\u001b[38;5;255mx", true).get(0).style.fg);
        // An index past the table is held to 255 rather than read as garbage.
        assertEquals(0xFFEEEEEE, PaneTermAnsi.parse("\u001b[38;5;900mx", true).get(0).style.fg);
    }

    @Test
    public void trueColourAndItsTruncatedForm() {
        assertEquals(0xFF0A141E, PaneTermAnsi.parse("\u001b[38;2;10;20;30mx", true).get(0).style.fg);
        assertEquals(0xFF0A141E, PaneTermAnsi.parse("\u001b[48:2:10:20:30mx", true).get(0).style.bg);
        // Missing channels set no colour, and the leftover parameters are read as codes of their own (2 is dim).
        PaneTermAnsi.Style s = PaneTermAnsi.parse("\u001b[38;2;10;20mx", true).get(0).style;
        assertEquals(0, s.fg);
        assertTrue(s.dim);
        assertTrue(PaneTermAnsi.parse("\u001b[38;5m\u001b[1mx", true).get(0).style.bold);
    }

    @Test
    public void resetInTheMiddleOfAListClearsEarlierStyleOnly() {
        PaneTermAnsi.Style s = PaneTermAnsi.parse("\u001b[1;0;4mx", true).get(0).style;
        assertFalse(s.bold);
        assertTrue(s.underline);
        assertEquals(0, PaneTermAnsi.parse("\u001b[mx\u001b[31m\u001b[mx", true).get(0).style.fg);
    }

    @Test
    public void reverseDimAndTheirOffSwitches() {
        PaneTermAnsi.Style s = PaneTermAnsi.parse("\u001b[2;7mx", true).get(0).style;
        assertTrue(s.dim);
        assertTrue(s.reverse);
        PaneTermAnsi.Style off = PaneTermAnsi.parse("\u001b[1;2;4;7m\u001b[22;24;27mx", true).get(0).style;
        assertFalse(off.bold || off.dim || off.underline || off.reverse);
    }

    @Test
    public void foregroundAndBackgroundDefaultsRestoreIndependently() {
        PaneTermAnsi.Style s = PaneTermAnsi.parse("\u001b[31;42m\u001b[39mx", true).get(0).style;
        assertEquals(0, s.fg);
        assertEquals(PaneTermAnsi.color(2, true), s.bg);
    }

    @Test
    public void otherEscapesAreDroppedWithoutLosingText() {
        assertEquals("ab", plain(PaneTermAnsi.parse("a\u001b[2J\u001b[H\u001b]0;title\u0007b", true)));
        assertEquals("ab", plain(PaneTermAnsi.parse("a\u001b]8;;http://x\u001b\\b", true)));
        assertEquals("ab", plain(PaneTermAnsi.parse("a\u001b[?25lb", true)));
        assertEquals("ab", plain(PaneTermAnsi.parse("a\u001b(Bb", true)));
    }

    @Test
    public void anEscapeCutOffByTheEndOfTheCaptureLeavesNoEscByte() {
        // Not a complete sequence, so only the ESC byte goes.
        assertEquals("ab[3", plain(PaneTermAnsi.parse("ab\u001b[3", true)));
        assertEquals("ab", plain(PaneTermAnsi.parse("ab\u001b", true)));
        assertEquals("a", plain(PaneTermAnsi.parse("a\u001b[1b", true))); // a complete sequence with an unknown final byte
    }

    @Test
    public void aNonNumericParameterCountsAsZero() {
        assertFalse(PaneTermAnsi.parse("\u001b[1;?;4mq", true).get(0).style.bold);
        assertTrue(PaneTermAnsi.parse("\u001b[1;?;4mq", true).get(0).style.underline);
    }

    @Test
    public void trimBlankTailDropsEmptyRowsIncludingColourOnlyOnes() {
        assertEquals("$ ls\nfile", PaneTermAnsi.trimBlankTail("$ ls\nfile\n\n  \n\u001b[0m\n"));
        assertEquals("a\n\nb", PaneTermAnsi.trimBlankTail("a\n\nb\n\n"));
        assertEquals("", PaneTermAnsi.trimBlankTail("\n \n"));
        assertEquals("x\u00a0", PaneTermAnsi.trimBlankTail("x\u00a0\n\u00a0"));
    }
}
