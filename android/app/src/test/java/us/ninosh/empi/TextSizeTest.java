package us.ninosh.empi;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

public class TextSizeTest {
    @Test
    public void aStoredIndexOutOfRangeFallsToTheNearestSize() {
        assertEquals(0, TextSize.clamp(-3));
        assertEquals(3, TextSize.clamp(99));
        assertEquals(1.0f, TextSize.scaleOf(-1), 0f);
        assertEquals(1.45f, TextSize.scaleOf(10), 0f);
    }

    @Test
    public void eachStepIsLargerAndTheDefaultIsNotTheSmallest() {
        for (int i = 1; i < 4; i++) assertTrue(TextSize.scaleOf(i) > TextSize.scaleOf(i - 1));
        assertTrue(TextSize.scaleOf(TextSize.DEFAULT) > 1.0f);
    }
}
