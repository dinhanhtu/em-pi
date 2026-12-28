package us.ninosh.empi;

import static org.junit.Assert.assertArrayEquals;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import org.json.JSONObject;
import org.junit.Test;

public class NotifyPrefsLogicTest {
    @Test
    public void aKindNeverChosenIsOnExceptQuietMidRun() {
        assertTrue(NotifyPrefsLogic.on(null, "needs"));
        assertTrue(NotifyPrefsLogic.on("{}", "gate"));
        assertFalse(NotifyPrefsLogic.on("{}", "stalled"));
        assertFalse(NotifyPrefsLogic.on("{\"finish\":false}", "finish"));
    }

    @Test
    public void aChangeKeepsTheOtherChoicesAndTheFilterReadsIt() throws Exception {
        String saved = NotifyPrefsLogic.with("{\"needs\":false,\"quiet\":null}", "stalled", true);
        assertFalse(NotifyPrefsLogic.on(saved, "needs"));
        assertTrue(NotifyPrefsLogic.on(saved, "stalled"));
        assertTrue(NotifyFilter.wants(saved, "stalled", 0));
        assertFalse(NotifyFilter.wants(saved, "needs", 0));
        assertEquals("{\"x\":true}", NotifyPrefsLogic.with("not json", "x", true));
    }

    @Test
    public void quietHoursAreSetReadAndRemoved() {
        String set = NotifyPrefsLogic.withQuiet("{\"needs\":true}", new String[] {"22:00", "07:00", "Asia/Singapore"});
        assertArrayEquals(new String[] {"22:00", "07:00", "Asia/Singapore"}, NotifyPrefsLogic.quiet(set));
        // 23:00 in Singapore is 15:00 UTC: inside the hours, so the filter holds the event back
        assertFalse(NotifyFilter.wants(set, "needs", 15 * 3600_000L));
        assertNull(NotifyPrefsLogic.quiet(NotifyPrefsLogic.withQuiet(set, null)));
        assertTrue(NotifyPrefsLogic.on(NotifyPrefsLogic.withQuiet(set, null), "needs"));
    }

    @Test
    public void timesRoundTripThroughThePicker() {
        assertEquals("07:05", NotifyPrefsLogic.time(7, 5));
        assertEquals(22, NotifyPrefsLogic.hour("22:30"));
        assertEquals(30, NotifyPrefsLogic.minute("22:30"));
    }

    @Test
    public void aDigestSaveSendsEveryFieldWithOneChanged() throws Exception {
        JSONObject now = new JSONObject("{\"enabled\":false,\"time\":\"08:00\",\"budget\":5,\"routineBudget\":null,\"tz\":\"UTC\"}");
        JSONObject sent = new JSONObject(NotifyPrefsLogic.digestBody(now, "enabled", true, "Asia/Singapore"));
        assertTrue(sent.getBoolean("enabled"));
        assertEquals("08:00", sent.getString("time"));
        assertEquals(5, sent.getInt("budget"));
        assertTrue(sent.isNull("routineBudget"));
        assertEquals("Asia/Singapore", sent.getString("tz"));
        assertTrue(new JSONObject(NotifyPrefsLogic.digestBody(now, "budget", null, "UTC")).isNull("budget"));
    }

    @Test
    public void aLimitIsANumberAboveZeroOrEmptyForOff() throws Exception {
        assertNull(NotifyPrefsLogic.dollars("  "));
        assertEquals(12.5, NotifyPrefsLogic.dollars("12.5"), 0);
        assertTrue(NotifyPrefsLogic.dollars("0").isNaN());
        assertTrue(NotifyPrefsLogic.dollars("-3").isNaN());
        assertTrue(NotifyPrefsLogic.dollars("abc").isNaN());
        assertEquals("5", NotifyPrefsLogic.shown(new JSONObject("{\"budget\":5.0}"), "budget"));
        assertEquals("2.5", NotifyPrefsLogic.shown(new JSONObject("{\"budget\":2.5}"), "budget"));
        assertEquals("", NotifyPrefsLogic.shown(new JSONObject("{\"budget\":null}"), "budget"));
    }
}
