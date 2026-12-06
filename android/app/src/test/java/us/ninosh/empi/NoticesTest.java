package us.ninosh.empi;

import static org.junit.Assert.assertEquals;

import org.junit.Test;

public class NoticesTest {
    @Test public void everyServerKindHasItsOwnChannel() {
        for (String kind : new String[] {"needs", "idle", "stalled", "digest", "budget", "quota", "gate"}) assertEquals(kind, Notices.channelFor(kind));
    }

    @Test public void finishedAndUnknownKindsShareTheFinishedChannel() {
        assertEquals("finish", Notices.channelFor("finish"));
        assertEquals("finish", Notices.channelFor(""));
        assertEquals("finish", Notices.channelFor("something-newer"));
    }
}
