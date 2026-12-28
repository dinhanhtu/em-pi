package us.ninosh.empi;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

public class DashboardLinkTest {
    @Test
    public void onlyTheStatsAndInboxViewsAreNamed() {
        assertTrue(DashboardLink.validView("stats"));
        assertTrue(DashboardLink.validView("inbox"));
        assertTrue(DashboardLink.validView("projects"));
        assertTrue(DashboardLink.validView("devices"));
        assertTrue(DashboardLink.validView("sessions"));
        for (String v : new String[] {null, "", "devices/x", "stats/../x", "http://evil"}) assertFalse(DashboardLink.validView(v));
    }

    @Test
    public void aPaneWinsOverAViewAndAnythingElseIsTheHomePage() {
        assertEquals("https://s/", DashboardLink.of("https://s", null, null));
        assertEquals("https://s/#/stats", DashboardLink.of("https://s", null, "stats"));
        assertEquals("https://s/#/inbox", DashboardLink.of("https://s", null, "inbox"));
        assertEquals("https://s/", DashboardLink.of("https://s", "%1x", "http://evil"));
        assertTrue(DashboardLink.validView("console/%1"));
        assertEquals("https://s/", DashboardLink.of("https://s", null, "git/%1x"));
        assertEquals("https://s/", DashboardLink.of("https://s", null, "console/../x"));
        assertTrue(DashboardLink.validView("session/6638a004-1"));
        for (String v : new String[] {"session/..", "session/../x", "session/a b", "session/", "session/a/b"}) assertFalse(v, DashboardLink.validView(v));
    }
}
