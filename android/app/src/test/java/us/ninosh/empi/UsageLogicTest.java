package us.ninosh.empi;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Test;

import java.util.ArrayList;
import java.util.List;

public class UsageLogicTest {
    @Test
    public void aControlIsNamedByItsLabelThenDescriptionThenPlainText() {
        assertEquals("Reading tool: Search", UsageLogic.tapLabel("Reading tool: Search", "x", "y", "Button"));
        assertEquals("Smaller text", UsageLogic.tapLabel(null, "Smaller text", "A\u2212", "Button"));
        assertEquals("Show 3 older", UsageLogic.tapLabel(null, "", "Show 3 older", "Button"));
        assertEquals("+ Add pane", UsageLogic.tapLabel(null, null, "+ Add pane", "Button"));
        assertEquals("Back", UsageLogic.tapLabel(null, null, "\u2039 Back", "Button"));
        assertEquals("More", UsageLogic.tapLabel(null, null, "More \u25be", "Button"));
        assertEquals("Changed 3", UsageLogic.tapLabel(null, null, "Changed 3 \u25b4", "Button"));
        assertEquals("Button", UsageLogic.tapLabel(null, null, "\u2039 ~/Develop/em-pi", "Button"));
    }

    @Test
    public void textThatIsDataFallsBackToTheKindOfView() {
        assertEquals("Button", UsageLogic.tapLabel(null, "", "~/Develop/em-pi", "Button"));
        assertEquals("Button", UsageLogic.tapLabel(null, "", "fix the login bug please then deploy it", "Button"));
        assertEquals("LinearLayout", UsageLogic.tapLabel(null, "", "", "LinearLayout"));
    }

    @Test
    public void selectableProseWithoutAClickHandlerIsPassiveText() {
        assertTrue(UsageLogic.passiveText(true, false, false));
        assertTrue(UsageLogic.passiveText(false, true, false));
        assertFalse(UsageLogic.passiveText(false, true, true));
        assertFalse(UsageLogic.passiveText(false, false, false));
    }

    @Test
    public void descriptionsDropWhatFollowsAColonAndPathLikeWords() {
        assertEquals("Open", UsageLogic.scrub("Open: /home/travis/secret.txt"));
        assertEquals("Open pane", UsageLogic.scrub("Open travis@host pane notes.txt"));
        assertEquals("Open", UsageLogic.scrub("Open .env"));
    }

    @Test
    public void routesLoseTheirIdsAndQuery() {
        assertEquals("GET /api/panes/:id/session 500", UsageLogic.apiLabel("get", "/api/panes/rx:19ed04/session?after=3", 500));
        assertEquals("POST /api/panes/:id/ask 500", UsageLogic.apiLabel("POST", "/api/panes/12/ask", 500));
    }

    @Test
    public void onlyRealFailuresAreReported() {
        assertTrue(UsageLogic.worthReporting(500, "/api/panes/a/session", "GET"));
        assertFalse(UsageLogic.worthReporting(404, "/api/panes/a/session", "GET"));
        assertFalse(UsageLogic.worthReporting(409, "/api/panes/a/compact", "POST"));
        assertTrue(UsageLogic.worthReporting(404, "/api/panes/a/other", "GET"));
        assertFalse(UsageLogic.worthReporting(401, "/api/panes", "GET"));
        assertFalse(UsageLogic.worthReporting(500, "/api/usage", "POST"));
        assertFalse(UsageLogic.worthReporting(200, "/api/panes", "GET"));
    }

    @Test
    public void aGatewayPageIsNotTheDashboardsJson() {
        assertTrue(UsageLogic.gatewayPage(502, "text/html"));
        assertTrue(UsageLogic.gatewayPage(530, null));
        assertFalse(UsageLogic.gatewayPage(502, "application/json; charset=utf-8"));
        assertFalse(UsageLogic.gatewayPage(500, "text/html"));
    }

    @Test
    public void anOutageIsLoggedOnceAndALongRequestKeepsItsRoute() {
        UsageLogic.Outage o = new UsageLogic.Outage();
        assertEquals("Dashboard unreachable 502", o.seen(502, true, "GET /x 502"));
        assertNull(o.seen(502, true, "GET /y 502"));
        assertNull(o.seen(200, false, "GET /y 200"));
        assertEquals("Dashboard unreachable 530", o.seen(530, true, "GET /y 530"));
        assertEquals("POST /api/a 524", o.seen(524, true, "POST /api/a 524"));
    }

    @Test
    public void threeTapsOnOneControlInASecondAreRageExceptOnKeys() {
        UsageLogic.RageTaps r = new UsageLogic.RageTaps();
        Object a = new Object();
        Object b = new Object();
        assertFalse(r.hit(a, 0, false));
        assertFalse(r.hit(a, 300, false));
        assertTrue(r.hit(a, 600, false));
        assertFalse(r.hit(a, 700, false));
        assertFalse(r.hit(a, 1500, false));
        assertFalse(r.hit(b, 1600, false));
        assertFalse(r.hit(a, 2700, false));
        assertFalse(r.hit(a, 2800, true));
        assertFalse(r.hit(a, 2900, true));
        assertFalse(r.hit(a, 3000, true));
    }

    @Test
    public void aCrashNameKeepsEightyCharactersWithItsScreen() {
        assertEquals("IllegalStateException PaneScreen.java:12 in pane v1.43", UsageLogic.errorLabel("IllegalStateException PaneScreen.java:12", "pane", "1.43"));
        String label = UsageLogic.errorLabel("x".repeat(200), "pins", "1.43");
        assertEquals(80, label.length());
        assertTrue(label.endsWith(" in pins v1.43"));
    }

    @Test
    public void aQueueSendsFiftyAtATimeAndKeepsTwoHundredWhenPutBack() throws Exception {
        UsageQueue q = new UsageQueue();
        for (int i = 0; i < 120; i++) q.add(new UsageQueue.Event(i, "tap", "t" + i, 0));
        List<UsageQueue.Event> first = q.take();
        assertEquals(50, first.size());
        assertEquals("t50", q.take().get(0).label);
        for (int i = 0; i < 250; i++) q.add(new UsageQueue.Event(i, "tap", "n" + i, 0));
        q.putBack(first);
        List<UsageQueue.Event> all = new ArrayList<>();
        for (List<UsageQueue.Event> b = q.take(); !b.isEmpty(); b = q.take()) all.addAll(b);
        assertEquals(UsageQueue.KEEP, all.size());
        assertEquals("t0", all.get(0).label);
    }

    @Test
    public void theBodyIsWhatTheServerAccepts() throws Exception {
        List<UsageQueue.Event> batch = new ArrayList<>();
        batch.add(new UsageQueue.Event(5, "view", "pane", 0));
        batch.add(new UsageQueue.Event(6, "dwell", "pane", 4200));
        JSONArray events = new JSONObject(UsageQueue.json(batch)).getJSONArray("events");
        assertEquals("view", events.getJSONObject(0).getString("k"));
        assertFalse(events.getJSONObject(0).has("ms"));
        assertEquals(4200, events.getJSONObject(1).getLong("ms"));
    }

    @Test
    public void theTotalsChipShowsTheFigureAlone() throws Exception {
        assertEquals("Session", PaneHeadFormat.shortTotals(null));
        assertEquals("Session", PaneHeadFormat.shortTotals(new JSONObject("{\"cost\":null,\"tokens\":0}")));
        assertEquals("$149", PaneHeadFormat.shortTotals(new JSONObject("{\"cost\":149.2,\"tokens\":570000000}")));
        assertEquals("1.5K tok", PaneHeadFormat.shortTotals(new JSONObject("{\"cost\":null,\"tokens\":1500}")));
    }
}
