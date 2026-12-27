package us.ninosh.empi;

import static org.junit.Assert.assertEquals;

import org.junit.Test;

public class NoticeTapTest {
    @Test
    public void aPaneWinsOverAView() {
        NoticeTap tap = NoticeTap.of("rx:19ed04", "inbox");
        assertEquals(NoticeTap.Kind.PANE, tap.kind);
        assertEquals("rx:19ed04", tap.value);
    }

    @Test
    public void anInvalidPaneFallsBackToTheView() {
        assertEquals(NoticeTap.Kind.INBOX, NoticeTap.of("%1x", "inbox").kind);
        assertEquals(NoticeTap.Kind.NONE, NoticeTap.of("%1x", null).kind);
    }

    @Test
    public void onlyViewsWithoutANativeScreenGoToTheDashboard() {
        NoticeTap tap = NoticeTap.of(null, "console/%3");
        assertEquals(NoticeTap.Kind.DASHBOARD, tap.kind);
        assertEquals("console/%3", tap.value);
        assertEquals(NoticeTap.Kind.DASHBOARD, NoticeTap.of(null, "stats").kind);
        assertEquals(NoticeTap.Kind.NONE, NoticeTap.of(null, "http://evil").kind);
    }
}
