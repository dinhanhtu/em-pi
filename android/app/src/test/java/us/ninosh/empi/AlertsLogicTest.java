package us.ninosh.empi;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;

import org.junit.Test;

import java.util.Calendar;
import java.util.List;

public class AlertsLogicTest {
    private static final long HOUR = 3_600_000L;

    private static AlertsLogic.Alert alert(String id, long at, String title, String kind, String pane, String view, boolean held, boolean muted) {
        return new AlertsLogic.Alert(id, at, title, "", kind, pane, view, held, muted);
    }

    private static long noon(int daysAgo) {
        Calendar c = Calendar.getInstance();
        c.set(2026, Calendar.JUNE, 15, 12, 0, 0);
        c.add(Calendar.DAY_OF_YEAR, -daysAgo);
        return c.getTimeInMillis();
    }

    @Test
    public void parseKeepsNullsAndTheHeldAndMutedFlags() throws Exception {
        List<AlertsLogic.Alert> l = AlertsLogic.parse("{\"ok\":true,\"alerts\":[{\"id\":\"a\",\"at\":5,\"title\":\"T\",\"body\":\"B\",\"kind\":null,\"paneId\":null,\"view\":\"stats\",\"held\":true},"
            + "{\"id\":\"b\",\"at\":4,\"title\":\"U\",\"body\":\"\",\"kind\":\"needs\",\"paneId\":\"tmux:%3\",\"view\":null,\"held\":false,\"muted\":true}]}");
        assertNull(l.get(0).kind);
        assertEquals(true, l.get(0).held);
        assertEquals(true, l.get(1).muted);
        assertEquals("stats", AlertsLogic.route(l.get(0)));
    }

    @Test
    public void subNamesTheKindTheAgeAndWhyAnAlertWasNotSent() {
        long now = 100 * HOUR;
        assertEquals("needs you \u00b7 1h ago \u00b7 held by snooze", AlertsLogic.sub(alert("a", 99 * HOUR, "t", "needs", null, null, true, false), now));
        assertEquals("alert \u00b7 1h ago \u00b7 pane muted, not sent", AlertsLogic.sub(alert("a", 99 * HOUR, "t", null, null, null, false, true), now));
        assertEquals("custom \u00b7 1h ago", AlertsLogic.sub(alert("a", 99 * HOUR, "t", "custom", null, null, false, false), now));
    }

    @Test
    public void aPaneBeatsAViewAndAnUnknownViewOrBadPaneIdOpensNothing() {
        assertEquals("pane:rx:19ed04", AlertsLogic.route(alert("a", 0, "t", null, "rx:19ed04", "stats", false, false)));
        assertNull(AlertsLogic.route(alert("a", 0, "t", null, null, "elsewhere", false, false)));
        assertNull(AlertsLogic.route(alert("a", 0, "t", null, "../x", null, false, false)));
    }

    @Test
    public void filterScopesToUnsentAndNeedsEveryWordIncludingTheKindLabelAndTheHeldNote() {
        List<AlertsLogic.Alert> l = java.util.Arrays.asList(
            alert("a", 3, "Build done", "finish", null, null, false, false),
            alert("b", 2, "Build asks", "needs", null, null, true, false),
            alert("c", 1, "Other", "needs", null, null, false, true));
        assertEquals(2, AlertsLogic.filter(l, true, "").size());
        assertEquals("b", AlertsLogic.filter(l, false, "BUILD needs").get(0).id);
        assertEquals(1, AlertsLogic.filter(l, false, "build needs").size());
        assertEquals("c", AlertsLogic.filter(l, false, "pane muted").get(0).id);
        assertEquals(2, AlertsLogic.unsent(l));
    }

    @Test
    public void heldSinceCountsOnlyHeldAlertsNewerThanTheLastVisit() {
        List<AlertsLogic.Alert> l = java.util.Arrays.asList(
            alert("a", 30, "t", "needs", null, null, true, false),
            alert("b", 20, "t", "needs", null, null, true, false),
            alert("c", 25, "t", "needs", null, null, false, true),
            alert("d", 10, "t", "needs", null, null, true, false));
        assertEquals(3, AlertsLogic.heldSince(l, 0));
        assertEquals(1, AlertsLogic.heldSince(l, 20));
        assertEquals(0, AlertsLogic.heldSince(l, 30));
    }

    @Test
    public void dayHeadingsMarkOnlyTheFirstAlertOfEachDay() {
        long now = noon(0);
        List<AlertsLogic.Alert> l = java.util.Arrays.asList(
            alert("a", now - HOUR, "t", null, null, null, false, false),
            alert("b", now - 2 * HOUR, "t", null, null, null, false, false),
            alert("c", noon(1), "t", null, null, null, false, false),
            alert("d", noon(3), "t", null, null, null, false, false));
        java.util.Map<String, String> h = AlertsLogic.dayHeadings(l, now);
        assertEquals("Today", h.get("a"));
        assertNull(h.get("b"));
        assertEquals("Yesterday", h.get("c"));
        assertEquals("Fri 12 Jun", h.get("d"));
        assertEquals("Fri 12 Jun 2026", AlertsLogic.dayHeading(noon(3), noon(0) + 400L * 24 * HOUR));
    }
}
