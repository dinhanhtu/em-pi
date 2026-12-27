package us.ninosh.empi;

import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

public class PaneTermRecentTest {
    @Test
    public void onlyAQueryThatFoundSomethingIsKept() {
        assertTrue(PaneTermRecent.worth("make", 3));
        assertTrue(PaneTermRecent.worth(" ok ", 1));
        assertFalse(PaneTermRecent.worth("make", 0));
        assertFalse(PaneTermRecent.worth("m", 40));
        assertFalse(PaneTermRecent.worth("  a ", 40));
        assertFalse(PaneTermRecent.worth("", 0));
    }
}
