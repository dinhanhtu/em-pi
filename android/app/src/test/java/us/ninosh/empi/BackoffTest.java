package us.ninosh.empi;

import static org.junit.Assert.assertEquals;

import org.junit.Test;

public class BackoffTest {
    @Test
    public void doublesFromTwoSecondsAndStopsAtAMinute() {
        assertEquals(2_000, Backoff.delayMs(0));
        assertEquals(4_000, Backoff.delayMs(1));
        assertEquals(32_000, Backoff.delayMs(4));
        assertEquals(60_000, Backoff.delayMs(5));
        assertEquals(60_000, Backoff.delayMs(500));
    }

    @Test
    public void aNegativeCountIsTheFirstTry() {
        assertEquals(2_000, Backoff.delayMs(-3));
    }
}
