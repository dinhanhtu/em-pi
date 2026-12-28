package us.ninosh.empi;

import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

public class SwipeRowTest {
    @Test
    public void onlyAClearlySidewaysLeftDragTakesTheTouch() {
        assertTrue(SwipeRow.startsLeftDrag(-40, 5, 16));
        assertFalse(SwipeRow.startsLeftDrag(-10, 0, 16)); // inside the slop: still a tap
        assertFalse(SwipeRow.startsLeftDrag(40, 0, 16)); // to the right
        assertFalse(SwipeRow.startsLeftDrag(-40, 40, 16)); // diagonal: the page scrolls
        assertFalse(SwipeRow.startsLeftDrag(0, -80, 16)); // a vertical scroll
    }

    @Test
    public void aDragDeletesOnlyPastNinetySixDpAndAThirdOfTheRow() {
        float d = 3f;
        float width = 1000; // 333 dp: a third is 350 px, more than 96 dp (288 px)
        assertFalse(SwipeRow.commits(-300, width, d));
        assertTrue(SwipeRow.commits(-351, width, d));
        assertFalse(SwipeRow.commits(400, width, d)); // dragged right
        float narrow = 600; // a third is 210 px, so 96 dp (288 px) rules
        assertFalse(SwipeRow.commits(-250, narrow, d));
        assertTrue(SwipeRow.commits(-290, narrow, d));
    }
}
