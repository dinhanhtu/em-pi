package us.ninosh.empi;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;

import org.junit.Test;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

public class ComposeHistoryTest {
    private static final long DAY = 86_400_000L;

    @Test
    public void aBlankDraftStoresNothing() {
        assertNull(ComposeHistory.packDraft("  \n", 5));
    }

    @Test
    public void aDraftComesBackUnlessItIsOverAWeekOld() {
        String raw = ComposeHistory.packDraft("half written", 1000);
        assertEquals("half written", ComposeHistory.unpackDraft(raw, 1000 + 6 * DAY));
        assertEquals("", ComposeHistory.unpackDraft(raw, 1000 + 8 * DAY));
    }

    @Test
    public void aDamagedOrMissingDraftIsEmpty() {
        assertEquals("", ComposeHistory.unpackDraft(null, 0));
        assertEquals("", ComposeHistory.unpackDraft("{", 0));
        assertEquals("", ComposeHistory.unpackDraft("{\"t\":5,\"at\":1}", 0));
    }

    @Test
    public void aSentMessageMovesToTheFrontWithoutAnEarlierCopy() {
        List<String> list = ComposeHistory.pushRecent(Arrays.asList("b", "a"), " a ");
        assertEquals(Arrays.asList("a", "b"), list);
    }

    @Test
    public void onlyTheLatestTwentyAreKept() {
        List<String> list = new ArrayList<>();
        for (int i = 0; i < 25; i++) list = ComposeHistory.pushRecent(list, "m" + i);
        assertEquals(ComposeHistory.RECENT_MAX, list.size());
        assertEquals("m24", list.get(0));
        assertEquals("m5", list.get(list.size() - 1));
    }

    @Test
    public void blankTextIsNotRemembered() {
        assertEquals(Arrays.asList("a"), ComposeHistory.pushRecent(Arrays.asList("a"), "  "));
    }

    @Test
    public void theStoredListSurvivesAndIgnoresBadEntries() {
        assertEquals(Arrays.asList("x", "y"), ComposeHistory.unpackRecent(ComposeHistory.packRecent(Arrays.asList("x", "y"))));
        assertEquals(Arrays.asList("x"), ComposeHistory.unpackRecent("[\"x\",3,null]"));
        assertEquals(0, ComposeHistory.unpackRecent("not json").size());
    }
}
