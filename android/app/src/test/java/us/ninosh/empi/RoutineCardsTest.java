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

    private static RoutineCards.Card only(String known, String run) throws Exception {
        return RoutineCards.parse("{\"listed\":true,\"known\":[" + known + "],\"runs\":[" + run + "]}", NOW, UTC).cards.get(0);
    }

    private static final String MON_TUE = "{\"name\":\"daily\",\"days\":[\"mon\",\"tue\"],\"windows\":[\"09:00-12:00\"]}";
    private static final String IDLE_RUN = "{\"routine\":\"daily\",\"status\":\"running\",\"started\":\"2026-12-24T11:59:00Z\",\"steps\":[]}";

    @Test
    public void aRunIdleOutsideItsWindowsSaysWhenItContinues() throws Exception {
        RoutineCards.Card c = only(MON_TUE, IDLE_RUN);
        assertEquals("idle", c.liveTone);
        assertEquals("On a break, outside its time windows: it continues Mon 09:00. Nothing to do until then; Stop run ends it.", c.live);
        String open = "{\"name\":\"daily\",\"days\":[],\"windows\":[\"11:00-13:00\"]}";
        assertTrue(only(open, IDLE_RUN).live.startsWith("Nothing is running it at this moment."));
    }

    @Test
    public void aRunFarPastItsUsualTimeIsMarkedSlow() throws Exception {
        String run = "{\"routine\":\"daily\",\"status\":\"running\",\"started\":\"2026-12-24T08:00:00Z\",\"live\":true,\"usualMs\":3600000,"
            + "\"current\":{\"step\":\"work\",\"since\":\"2026-12-24T11:55:00Z\"},\"steps\":[]}";
        RoutineCards.Card c = only(MON_TUE, run);
        assertTrue(c.slow);
        assertEquals("Working now on work \u00b7 started 5m ago \u00b7 run started 4h ago, usually takes 1h: well past that", c.live);
        assertFalse(only(MON_TUE, run.replace("08:00:00Z", "11:30:00Z")).slow);
    }

    @Test
    public void aDoneRunWhoseStepsAllSkippedSaysNothingRan() throws Exception {
        String run = "{\"routine\":\"daily\",\"status\":\"done\",\"started\":\"2026-12-24T11:00:00Z\",\"steps\":[{\"id\":\"a\",\"status\":\"skipped\"},{\"id\":\"b\",\"status\":\"skipped\"}]}";
        assertTrue(only(MON_TUE, run).skipped.startsWith("Finished, but every step was skipped"));
        assertNull(only(MON_TUE, run.replace("\"b\",\"status\":\"skipped\"", "\"b\",\"status\":\"done\"")).skipped);
    }

    @Test
    public void aFailureRepeatedOnEveryRunOffersPauseUnlessItIsAlreadyHeld() throws Exception {
        String run = "{\"routine\":\"daily\",\"status\":\"failed\",\"started\":\"2026-12-24T11:00:00Z\",\"failedInRow\":3,\"steps\":[]}";
        assertEquals("The last 3 runs all failed. Pausing holds the routine until you resume it.", only(MON_TUE, run).streak);
        assertNull(only(MON_TUE, run.replace("3", "1")).streak);
        assertNull(only(MON_TUE.replace("\"windows\"", "\"paused\":{\"until\":null},\"windows\""), run).streak);
    }

    @Test
    public void aRoutineFileEmRefusedIsListedWithItsFileNameAndWhy() throws Exception {
        RoutineCards c = RoutineCards.parse("{\"bad\":[{\"file\":\"/x/routines/broken.yml\",\"error\":\"cwd: /nope is not a folder\"}],\"runs\":[]}", NOW, UTC);
        assertEquals("broken.yml: cwd: /nope is not a folder", c.bad.get(0));
    }

    @Test
    public void aRunEmNoLongerListsIsGoneAndEmsStopNoteIsInPlainWords() throws Exception {
        assertTrue(RoutineCards.parse(JSON, NOW, UTC).cards.get(1).gone);
        assertEquals("Stopped: em closed the run.", RoutineNotes.stopNote("em: stopped run abc"));
        assertTrue(RoutineNotes.stopNote("stopping run abc").startsWith("Stop sent:"));
    }

    @Test
    public void nextRunMoreThanAWeekOffIsLeftOut() {
        assertNull(RoutineWords.nextLine("2027-01-20T09:00:00Z", NOW, UTC));
        assertEquals("on hold", RoutineWords.holdLine(null, UTC));
    }
}
