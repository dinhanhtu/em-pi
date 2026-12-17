package us.ninosh.empi;

import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

public class PaneIdsTest {
    @Test
    public void onlyATmuxPaneIdGoesIntoAUrl() {
        assertTrue(PaneIds.valid("%12"));
        assertTrue(PaneIds.valid("rx:0c0556"));
        assertFalse(PaneIds.valid(null));
        assertFalse(PaneIds.valid(""));
        assertFalse(PaneIds.valid("12"));
        assertFalse(PaneIds.valid("%12/../x"));
        assertFalse(PaneIds.valid("%1 2"));
        assertFalse(PaneIds.valid("%"));
        assertFalse(PaneIds.valid("rx:0c055"));
        assertFalse(PaneIds.valid("rx:0C0556"));
        assertFalse(PaneIds.valid("rx:0c0556/../x"));
        assertFalse(PaneIds.valid("%1234567890"));
    }
}
