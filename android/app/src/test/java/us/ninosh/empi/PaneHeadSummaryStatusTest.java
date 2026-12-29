package us.ninosh.empi;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;

import org.junit.Test;

public class PaneHeadSummaryStatusTest {
    @Test
    public void eachPartOfTheSummaryNamesItsStatus() {
        assertEquals("working", PaneHeadBars.statusOf("working 20 min"));
        assertEquals("idle", PaneHeadBars.statusOf("idle 10 min"));
        assertEquals("attention", PaneHeadBars.statusOf("waiting for you 3 min"));
    }

    @Test
    public void aPartThatNamesNoStatusGetsNoColour() {
        assertNull(PaneHeadBars.statusOf(""));
        assertNull(PaneHeadBars.statusOf("idleness 4 min"));
    }
}
