package us.ninosh.empi;

import static org.junit.Assert.assertEquals;

import java.util.Arrays;
import java.util.Collections;

import org.junit.Test;

public class QuotaStripTest {
    @Test
    public void rowsJoinOnOneLineInTheGivenOrder() {
        assertEquals("Claude 5h 42%  Alibaba 7d 9%", QuotaStrip.text(Arrays.asList(
                new String[] {"Claude", "5h 42%", "ok"}, new String[] {"Alibaba", "7d 9%", "ok"})));
    }

    @Test
    public void staleMarkerStaysInTheText() {
        assertEquals("agy 5h 80% stale", QuotaStrip.text(Collections.singletonList(new String[] {"agy", "5h 80% stale", "warn"})));
    }

    @Test
    public void noRowsIsEmptyText() {
        assertEquals("", QuotaStrip.text(Collections.emptyList()));
    }

    @Test
    public void badgeCountsCapAtNine() {
        assertEquals("", NavGlyph.countText(0));
        assertEquals("", NavGlyph.countText(-3));
        assertEquals("1", NavGlyph.countText(1));
        assertEquals("9", NavGlyph.countText(9));
        assertEquals("9+", NavGlyph.countText(10));
    }
}
