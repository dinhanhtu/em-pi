package us.ninosh.empi;

import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

public class NotifyFilterTest {
    // 2026-01-01T23:30:00Z
    private static final long NIGHT = 1_767_310_200_000L;

    @Test public void everythingIsOnUntilChosenExceptStalled() {
        assertTrue(NotifyFilter.wants(null, "needs", NIGHT));
        assertTrue(NotifyFilter.wants("", "digest", NIGHT));
        assertFalse(NotifyFilter.wants("", "stalled", NIGHT));
        assertFalse(NotifyFilter.wants("{\"finish\":true,\"quiet\":null}", "stalled", NIGHT));
        assertTrue(NotifyFilter.wants("{\"stalled\":true,\"quiet\":null}", "stalled", NIGHT));
    }

    @Test public void aKindSwitchedOffIsDroppedAndOthersStay() {
        String p = "{\"idle\":false,\"needs\":true,\"quiet\":null}";
        assertFalse(NotifyFilter.wants(p, "idle", NIGHT));
        assertTrue(NotifyFilter.wants(p, "needs", NIGHT));
        assertTrue(NotifyFilter.wants(p, "budget", NIGHT));
    }

    @Test public void quietHoursMayCrossMidnightInTheirOwnZone() {
        String utc = "{\"quiet\":{\"from\":\"22:00\",\"to\":\"07:00\",\"tz\":\"UTC\"}}";
        assertFalse(NotifyFilter.wants(utc, "needs", NIGHT));
        // 23:30 UTC is 06:30 in Ho Chi Minh City: still inside; 12:00 there is outside.
        String hcm = "{\"quiet\":{\"from\":\"22:00\",\"to\":\"07:00\",\"tz\":\"Asia/Ho_Chi_Minh\"}}";
        assertFalse(NotifyFilter.wants(hcm, "needs", NIGHT));
        assertTrue(NotifyFilter.wants(hcm, "needs", NIGHT + 5L * 3_600_000L));
    }

    @Test public void theTestNotificationAlwaysShows() {
        assertTrue(NotifyFilter.wants("{\"quiet\":{\"from\":\"00:00\",\"to\":\"23:59\",\"tz\":\"UTC\"}}", "", NIGHT));
    }
}
