package us.ninosh.empi;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

import java.util.Locale;
import java.util.TimeZone;

public class PaneQueueTimeTest {
    private static final TimeZone UTC = TimeZone.getTimeZone("UTC");
    /** 2024-01-01 10:00:00 UTC. */
    private static final long NOW = 1_704_103_200_000L;
    private static final long HOUR = 3_600_000L;

    @Test
    public void aClockTimeAlreadyPastTodayMeansTomorrow() {
        assertEquals(NOW + 23 * HOUR, (long) PaneQueueTime.nextClock("09:00", NOW, UTC));
        assertEquals(NOW + HOUR + HOUR / 2, (long) PaneQueueTime.nextClock("11:30", NOW, UTC));
    }

    @Test
    public void theMinuteItIsNowMeansTomorrowToo() {
        assertEquals(NOW + 24 * HOUR, (long) PaneQueueTime.nextClock("10:00", NOW, UTC));
    }

    @Test
    public void somethingThatIsNotHhMmIsNotATime() {
        assertNull(PaneQueueTime.nextClock("9:00", NOW, UTC));
        assertNull(PaneQueueTime.nextClock("24:00", NOW, UTC));
        assertNull(PaneQueueTime.nextClock("", NOW, UTC));
    }

    @Test
    public void whenToAtMapsEachChoice() {
        PaneQueueTime.At idle = PaneQueueTime.whenToAt(PaneQueueTime.When.IDLE, NOW, UTC);
        assertFalse(idle.timed);
        assertEquals(NOW + 30 * 60_000L, PaneQueueTime.whenToAt(PaneQueueTime.When.in(30), NOW, UTC).at);
        assertEquals(NOW + 12 * HOUR, PaneQueueTime.whenToAt(PaneQueueTime.When.clock("22:00"), NOW, UTC).at);
        long reset = NOW / 1000 + 600;
        assertEquals(reset * 1000 + PaneQueueTime.RESET_MARGIN_MS, PaneQueueTime.whenToAt(PaneQueueTime.When.reset(reset), NOW, UTC).at);
    }

    @Test
    public void aResetThatHasPassedCannotBeUsed() {
        assertNull(PaneQueueTime.whenToAt(PaneQueueTime.When.reset(NOW / 1000 - 5), NOW, UTC));
        assertNull(PaneQueueTime.whenToAt(PaneQueueTime.When.clock("bad"), NOW, UTC));
    }

    @Test
    public void picturesLimitHowFarAResetMayBe() {
        long near = NOW / 1000 + 86_400;
        long far = NOW / 1000 + 6 * 86_400;
        assertTrue(PaneQueueTime.resetOfferable(far, false, NOW));
        assertTrue(PaneQueueTime.resetOfferable(near, true, NOW));
        assertFalse(PaneQueueTime.resetOfferable(far, true, NOW));
    }

    @Test
    public void dueLabelSaysWhenIdleForAMessageWithNoTime() {
        assertEquals("when idle", PaneQueueTime.dueLabel(NOW, NOW, NOW, Locale.US, UTC));
        assertEquals("when idle", PaneQueueTime.dueLabel(NOW + 500, NOW, NOW, Locale.US, UTC));
    }

    @Test
    public void dueLabelNamesTheDayOnlyWhenItIsNotToday() {
        String today = PaneQueueTime.dueLabel(NOW + 2 * HOUR, NOW, NOW, Locale.US, UTC);
        assertTrue(today, today.startsWith("at ") && !today.contains("Tue"));
        String later = PaneQueueTime.dueLabel(NOW + 24 * HOUR, NOW, NOW, Locale.US, UTC);
        assertTrue(later, later.startsWith("at Tue "));
        assertTrue(PaneQueueTime.dueLabel(NOW - HOUR, NOW - 2 * HOUR, NOW, Locale.US, UTC).startsWith("was due "));
    }

    @Test
    public void editingRestoresTheClockOnlyForAMessageThatWaitsForOne() {
        assertEquals("14:05", PaneQueueTime.queuedClock(NOW + 4 * HOUR + 5 * 60_000L, NOW, NOW, UTC));
        assertNull(PaneQueueTime.queuedClock(NOW, NOW, NOW, UTC));
        assertNull(PaneQueueTime.queuedClock(NOW - HOUR, NOW - 2 * HOUR, NOW, UTC));
    }

    @Test
    public void editPromptOnlyAsksWhenSomethingWouldBeLost() {
        assertNull(PaneQueueTime.editPrompt("  ", 0));
        assertEquals("Editing this queued message will replace what is in the box. Continue?", PaneQueueTime.editPrompt("draft", 0));
        assertEquals("Editing this queued message will drop the 1 attached picture. Continue?", PaneQueueTime.editPrompt("", 1));
        assertEquals("Editing this queued message will replace what is in the box and drop the 2 attached pictures. Continue?", PaneQueueTime.editPrompt("x", 2));
    }

    @Test
    public void resetLabelCountsDownInTheLargestUnits() {
        long sec = NOW / 1000;
        assertEquals("now", PaneQueueTime.resetLabel(sec, NOW));
        assertEquals("now", PaneQueueTime.resetLabel(sec - 100, NOW));
        assertEquals("12m", PaneQueueTime.resetLabel(sec + 12 * 60, NOW));
        assertEquals("2h 10m", PaneQueueTime.resetLabel(sec + 130 * 60, NOW));
        assertEquals("1d 3h", PaneQueueTime.resetLabel(sec + 27 * 3600, NOW));
    }
}
