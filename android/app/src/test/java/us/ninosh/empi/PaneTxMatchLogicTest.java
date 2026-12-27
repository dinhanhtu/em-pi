package us.ninosh.empi;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

import java.util.List;
import org.junit.Test;

public class PaneTxMatchLogicTest {
    @Test
    public void findsEveryOccurrenceInAnyCaseWithoutOverlap() {
        // the second "a" of "Aaa" cannot start a match that reuses the first match's letters
        List<int[]> at = PaneTxMatchLogic.offsets("Aaa aa", " AA ");
        assertEquals(2, at.size());
        assertEquals(0, at.get(0)[0]);
        assertEquals(2, at.get(0)[1]);
        assertEquals(4, at.get(1)[0]);
        assertEquals(6, at.get(1)[1]);
    }

    @Test
    public void blankQueryAndLengthChangingLettersFindNothing() {
        assertTrue(PaneTxMatchLogic.offsets("some text", "  ").isEmpty());
        // U+0130 lower-cases to two chars, so offsets would not fit the original text.
        assertTrue(PaneTxMatchLogic.offsets("\u0130 x", "x").isEmpty());
    }

    @Test
    public void steppingWrapsAtBothEnds() {
        assertEquals(0, PaneTxMatchLogic.step(2, 1, 3));
        assertEquals(2, PaneTxMatchLogic.step(0, -1, 3));
        assertEquals(0, PaneTxMatchLogic.step(0, 1, 0));
    }
}
