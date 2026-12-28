package us.ninosh.empi;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

import java.time.Instant;
import java.util.Arrays;
import java.util.List;

public class InboxScopeTest {
    private static final long NOW = Instant.parse("2026-12-28T12:00:00Z").toEpochMilli();

    private static InboxScope read(String runs) throws Exception {
        String known = "[{\"name\":\"shop-nightly\",\"project\":\"/home/me/shop\"},{\"name\":\"blog\",\"cwd\":\"/home/me/blog\"},"
                + "{\"name\":\"loose\",\"cwd\":\"relative\"}]";
        return InboxScope.parse("{\"known\":" + known + ",\"runs\":" + runs + "}", NOW);
    }

    @Test
    public void chipsAreSortedByNameAndEndWithNoProjectWhenSomeRoutineHasNone() throws Exception {
        List<InboxScope.Chip> chips = read("[]").chips();
        assertEquals(3, chips.size());
        assertEquals("blog", chips.get(0).name);
        assertEquals("shop", chips.get(1).name);
        assertEquals("", chips.get(2).folder);
        assertEquals("No project", chips.get(2).name);
    }

    @Test
    public void oneProjectAloneIsNoChoice() throws Exception {
        InboxScope one = InboxScope.parse("{\"known\":[{\"name\":\"a\",\"project\":\"/x/a\"}],\"runs\":[]}", NOW);
        assertTrue(one.chips().isEmpty());
    }

    @Test
    public void aRoutineTheServerDoesNotKnowBelongsToNoProject() throws Exception {
        InboxScope s = read("[]");
        assertTrue(s.inProject("", "ghost"));
        assertFalse(s.inProject("/home/me/shop", "ghost"));
        assertTrue(s.inProject(null, "ghost"));
        assertTrue(s.inProject("/home/me/blog", "blog"));
    }

    @Test
    public void aStoredPickThatNoChipHasFallsBackToAll() throws Exception {
        List<InboxScope.Chip> chips = read("[]").chips();
        assertNull(InboxScope.validPick("*", chips));
        assertNull(InboxScope.validPick("/gone", chips));
        assertEquals("", InboxScope.validPick("", chips));
    }

    @Test
    public void failedAndStuckRunsWaitOnTheUserButLiveAndRetryingOnesDoNot() throws Exception {
        String runs = "[{\"routine\":\"shop-nightly\",\"status\":\"failed\",\"steps\":[]},"
                + "{\"routine\":\"shop-nightly\",\"status\":\"running\",\"live\":true,\"current\":{\"step\":\"a\"},\"steps\":[]},"
                + "{\"routine\":\"blog\",\"status\":\"running\",\"current\":{\"step\":\"a\"},\"steps\":[]},"
                + "{\"routine\":\"blog\",\"status\":\"running\",\"steps\":[{\"status\":\"retry\",\"retryAt\":\"2026-12-28T12:05:00Z\"}]},"
                + "{\"routine\":\"loose\",\"status\":\"running\",\"started\":\"2026-12-28T11:30:00Z\",\"steps\":[]},"
                + "{\"routine\":\"loose\",\"status\":\"running\",\"started\":\"2026-12-28T11:55:00Z\",\"steps\":[]}]";
        InboxScope s = read(runs);
        List<String> gates = Arrays.asList("shop-nightly", "blog");
        assertEquals(2, s.attention("/home/me/shop", gates));
        assertEquals(2, s.attention("/home/me/blog", gates));
        assertEquals(1, s.attention("", gates));
        assertEquals(5, s.attention(null, gates));
    }
}
