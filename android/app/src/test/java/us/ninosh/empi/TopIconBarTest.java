package us.ninosh.empi;

import static org.junit.Assert.assertEquals;

import org.junit.Test;

public class TopIconBarTest {
    @Test
    public void aWideCellKeepsTheFullCircle() {
        assertEquals(40, TopIconBar.discSize(60, 40, 3));
    }

    @Test
    public void aNarrowCellShrinksTheCircleToLeaveAGap() {
        assertEquals(29, TopIconBar.discSize(32, 40, 3));
    }

    @Test
    public void aCellNarrowerThanTheGapGivesNothingNegative() {
        assertEquals(0, TopIconBar.discSize(2, 40, 3));
    }
}
