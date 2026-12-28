package us.ninosh.empi;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

import java.time.Instant;
import java.time.ZoneId;

public class RoutineCardsTest {
    private static final ZoneId UTC = ZoneId.of("UTC");
    private static final long NOW = Instant.parse("2026-12-24T12:00:00Z").toEpochMilli();

    private static final String JSON = "{\"listed\":true,"
        + "\"known\":["
        + "{\"name\":\"daily\",\"description\":\"d\",\"days\":[\"mon\",\"tue\"],\"windows\":[\"09:00-12:00\"],\"repeat\":\"2h\",\"project\":\"/home/me/shop\","
        + "\"next\":\"2026-12-25T09:30:00Z\",\"paused\":null},"
        + "{\"name\":\"nightly\",\"days\":[],\"windows\":[],\"repeat\":null,\"paused\":{\"until\":\"2026-12-30T00:00:00Z\"}},"
        + "{\"name\":\"fresh\",\"days\":[],\"windows\":[],\"repeat\":null}],"
        + "\"runs\":["
        + "{\"routine\":\"daily\",\"status\":\"done\",\"started\":\"2026-12-24T11:00:00Z\",\"finished\":\"2026-12-24T11:04:00Z\",\"result\":\"merged. CI: failure\",\"steps\":[{\"id\":\"scan\",\"status\":\"done\"}]},"
        + "{\"routine\":\"nightly\",\"status\":\"failed\",\"started\":\"2026-12-24T09:00:00Z\",\"finished\":\"2026-12-24T09:00:30Z\",\"error\":null,"
        + "\"steps\":[{\"id\":\"fetch\",\"status\":\"failed\",\"error\":\"auth: refused\"}]},"
        + "{\"routine\":\"removed\",\"status\":\"running\",\"started\":\"2026-12-24T11:59:00Z\",\"live\":true,\"current\":{\"step\":\"work\",\"since\":\"2026-12-24T11:55:00Z\"},\"steps\":[]}]}";

    @Test
    public void failedFirstThenRunningThenFinishedThenNeverRun() throws Exception {
        RoutineCards c = RoutineCards.parse(JSON, NOW, UTC);
        assertEquals("nightly", c.cards.get(0).name);
        assertEquals("removed", c.cards.get(1).name);
        assertEquals("daily", c.cards.get(2).name);
        assertEquals("fresh", c.cards.get(3).name);
        assertEquals("never run \u00b7 daily", c.cards.get(3).sub);
    }

    @Test
    public void aFailedRunNamesItsStepAndWhyAndOffersRetry() throws Exception {
        RoutineCards.Card n = RoutineCards.parse(JSON, NOW, UTC).cards.get(0);
        assertEquals("failed at fetch \u00b7 took 30s \u00b7 2h ago", n.sub);
        assertEquals("auth: refused", n.failure);
        assertEquals("failed", n.tone);
        assertTrue(n.canRetry);
        assertTrue(n.canRun);
        assertFalse(n.canStop);
        assertTrue(n.paused);
        assertEquals("on hold until Dec 30, 00:00", n.hold);
    }

    @Test
    public void aRunningRunOffersOnlyStopEvenWhenEmListsNoRoutineByThatName() throws Exception {
        RoutineCards.Card r = RoutineCards.parse(JSON, NOW, UTC).cards.get(1);
        assertTrue(r.canStop);
        assertFalse(r.canRun);
        assertFalse(r.canRetry);
        assertEquals("live", r.liveTone);
        assertEquals("Working now on work \u00b7 started 5m ago", r.live);
    }

    @Test
    public void aFinishedRunShowsItsScheduleNextRunAndAResultThatQuotesAFailingCi() throws Exception {
        RoutineCards.Card d = RoutineCards.parse(JSON, NOW, UTC).cards.get(2);
        assertEquals("mon,tue \u00b7 09:00-12:00 \u00b7 every 2h", d.schedule);
        assertEquals("next run tomorrow 09:30", d.next);
        assertEquals("Last result: ", d.resultLabel);
        assertTrue(d.resultBad);
        assertEquals("/home/me/shop", d.folder);
        assertEquals("done \u00b7 took 4m \u00b7 56m ago", d.sub);
    }

    @Test
    public void aRunMarkedRunningWithNoLockIsStuckAndNeedsThePerson() throws Exception {
        String json = "{\"runs\":[{\"routine\":\"x\",\"status\":\"running\",\"started\":\"2026-12-24T11:00:00Z\",\"current\":{\"step\":\"work\",\"since\":\"2026-12-24T11:00:00Z\"},\"steps\":[]}]}";
        RoutineCards.Card x = RoutineCards.parse(json, NOW, UTC).cards.get(0);
        assertEquals("stuck", x.liveTone);
        assertEquals("failed", x.tone);
    }

    @Test
    public void nextRunMoreThanAWeekOffIsLeftOut() {
        assertNull(RoutineWords.nextLine("2027-01-20T09:00:00Z", NOW, UTC));
        assertEquals("on hold", RoutineWords.holdLine(null, UTC));
    }
}
