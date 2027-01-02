package us.ninosh.empi;

import static org.junit.Assert.assertEquals;

import org.junit.Test;

public class SheetInsetsTest {
    @Test
    public void aKeyboardTallerThanAFifthOfTheScreenIsCounted() {
        assertEquals(900, SheetInsets.keyboardPx(2400, 1500, 2400));
    }

    @Test
    public void aNavigationBarAloneIsNotTheKeyboard() {
        assertEquals(0, SheetInsets.keyboardPx(2400, 2280, 2400));
    }

    @Test
    public void anUncoveredSheetNeedsNoPadding() {
        assertEquals(0, SheetInsets.keyboardPx(2400, 2400, 2400));
    }
}
