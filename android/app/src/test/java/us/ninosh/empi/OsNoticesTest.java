package us.ninosh.empi;

import static org.junit.Assert.assertEquals;

import org.junit.Test;

import java.util.Arrays;
import java.util.LinkedHashSet;
import java.util.Set;

public class OsNoticesTest {
    private static final String JSON = "{\"notices\":["
        + "{\"id\":\"a\",\"at\":1000,\"app\":\"Signal\",\"title\":\"Mum\",\"body\":\"call me\",\"readAt\":null},"
        + "{\"id\":\"b\",\"at\":1000,\"app\":\"\",\"title\":\"\",\"body\":\"disk low\",\"readAt\":2000},"
        + "{\"id\":\"c\",\"at\":1000,\"app\":\"Mail\",\"title\":\"Hi\",\"body\":\"\"},"
        + "{\"title\":\"no id\"}],\"unread\":2}";

    @Test
    public void readAndUnreadAreSplitAndANoticeWithoutAnIdIsDropped() throws Exception {
        OsNotices n = OsNotices.parse(JSON);
        assertEquals(Arrays.asList("a", "c"), Arrays.asList(n.unread.get(0).id, n.unread.get(1).id));
        assertEquals(1, n.read.size());
        assertEquals("b", n.read.get(0).id);
    }

    @Test
    public void aNoticeAnotherDeviceMarkedReadStopsBeingTicked() throws Exception {
        OsNotices n = OsNotices.parse(JSON);
        Set<String> picked = new LinkedHashSet<>(Arrays.asList("a", "b", "gone"));
        assertEquals(new LinkedHashSet<>(Arrays.asList("a")), n.stillUnread(picked));
    }

    @Test
    public void sourceNamesTheAppAndHowLongAgo() throws Exception {
        OsNotices n = OsNotices.parse(JSON);
        assertEquals("Signal \u00b7 5m ago", n.unread.get(0).source(1000 + 5 * 60_000L));
        assertEquals("just now", n.read.get(0).source(1000));
    }

    @Test
    public void theMarkReadBodyListsTheTickedIds() {
        assertEquals("{\"ids\":[\"a\",\"c\"]}", OsNotices.readBody(new LinkedHashSet<>(Arrays.asList("a", "c"))));
    }
}
