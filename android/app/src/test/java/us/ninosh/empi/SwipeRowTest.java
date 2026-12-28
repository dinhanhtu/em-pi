package us.ninosh.empi;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

public class SwipeRowTest {
    @Test
    public void onlyAClearlySidewaysDragTakesTheTouch() {
        assertEquals(-1, SwipeRow.direction(-40, 5, 16, true));
        assertEquals(-1, SwipeRow.direction(-40, 5, 16, false));
        assertEquals(1, SwipeRow.direction(40, -5, 16, true));
        assertEquals(0, SwipeRow.direction(40, 0, 16, false)); // a row with no right action ignores a right drag
        assertEquals(0, SwipeRow.direction(-10, 0, 16, true)); // inside the slop: still a tap
        assertEquals(0, SwipeRow.direction(-40, 40, 16, true)); // diagonal: the page scrolls
        assertEquals(0, SwipeRow.direction(0, -80, 16, true)); // a vertical scroll
    }

    @Test
    public void aDragCountsOnlyPastNinetySixDpAndAThirdOfTheRowInItsOwnDirection() {
        float d = 3f;
        float width = 1000; // 333 dp: a third is 350 px, more than 96 dp (288 px)
        assertFalse(SwipeRow.commits(-300, -1, width, d));
        assertTrue(SwipeRow.commits(-351, -1, width, d));
        assertFalse(SwipeRow.commits(400, -1, width, d)); // dragged right while going left
        assertFalse(SwipeRow.commits(300, 1, width, d));
        assertTrue(SwipeRow.commits(351, 1, width, d));
        float narrow = 600; // a third is 210 px, so 96 dp (288 px) rules
        assertFalse(SwipeRow.commits(-250, -1, narrow, d));
        assertTrue(SwipeRow.commits(-290, -1, narrow, d));
    }
}
