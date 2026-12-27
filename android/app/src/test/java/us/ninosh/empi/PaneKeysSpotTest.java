package us.ninosh.empi;

import static org.junit.Assert.assertArrayEquals;
import static org.junit.Assert.assertEquals;

import org.junit.Test;

public class PaneKeysSpotTest {
    @Test
    public void aSavedSpotReadsBackAndJunkIsTheRestingPlace() {
        assertArrayEquals(new int[] {-30, 12}, PaneKeysSpot.parse(PaneKeysSpot.pack(-30, 12)));
        assertArrayEquals(new int[] {0, 0}, PaneKeysSpot.parse(null));
        assertArrayEquals(new int[] {0, 0}, PaneKeysSpot.parse("12"));
        assertArrayEquals(new int[] {0, 0}, PaneKeysSpot.parse("a,b"));
        assertArrayEquals(new int[] {5, 7}, PaneKeysSpot.parse(" 5 , 7 "));
    }

    @Test
    public void thePadStaysInsideTheRoomItHas() {
        assertEquals(10, PaneKeysSpot.clamp(-50, 100, 10, 400));
        assertEquals(300, PaneKeysSpot.clamp(900, 100, 10, 400));
        assertEquals(120, PaneKeysSpot.clamp(120, 100, 10, 400));
        assertEquals(10, PaneKeysSpot.clamp(120, 500, 10, 400));
    }
}
