package us.ninosh.empi;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;

import org.junit.Test;

public class PaneTxTrailTest {
    @Test
    public void backOutLandsOnTheSessionThePaneMovedOnTo() {
        PaneTxTrail trail = new PaneTxTrail();
        assertFalse(trail.away());
        trail.leave("pane-session");
        trail.leave("sub-agent");
        trail.rehome("new-pane-session");
        assertEquals("sub-agent", trail.back());
        assertEquals("new-pane-session", trail.back());
        assertFalse(trail.away());
    }
}
