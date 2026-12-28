package us.ninosh.empi;

import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

public class SearchRecentTest {
    @Test
    public void onlyAQueryThatFoundSomethingIsKept() {
        assertTrue(SearchRecent.worth("make", 3));
        assertTrue(SearchRecent.worth(" ok ", 1));
        assertFalse(SearchRecent.worth("make", 0));
        assertFalse(SearchRecent.worth("m", 40));
        assertFalse(SearchRecent.worth("  a ", 40));
        assertFalse(SearchRecent.worth("", 0));
    }
}
