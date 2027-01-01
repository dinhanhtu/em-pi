package us.ninosh.empi;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

public class ConsolePadLogicTest {
    @Test
    public void leftAndRightMoveOneCharacterAndStopAtTheEnds() {
        assertEquals(2, ConsolePadLogic.edit("abc", 3, 3, "Left").caret);
        assertEquals(0, ConsolePadLogic.edit("abc", 0, 0, "Left").caret);
        assertEquals(1, ConsolePadLogic.edit("abc", 0, 0, "Right").caret);
        assertEquals(3, ConsolePadLogic.edit("abc", 3, 3, "Right").caret);
    }

    @Test
    public void anArrowOverASelectionDropsItAtTheNearEnd() {
        assertEquals(1, ConsolePadLogic.edit("abcd", 1, 3, "Left").caret);
        assertEquals(3, ConsolePadLogic.edit("abcd", 3, 1, "Right").caret);
    }

    @Test
    public void aCharacterOutsideTheBasicPlaneMovesAsOne() {
        String s = "a\uD83D\uDE00b";
        assertEquals(1, ConsolePadLogic.edit(s, 3, 3, "Left").caret);
        assertEquals(3, ConsolePadLogic.edit(s, 1, 1, "Right").caret);
        ConsoleFiles.Edit e = ConsolePadLogic.edit(s, 3, 3, "BSpace");
        assertEquals("ab", e.value);
        assertEquals(1, e.caret);
    }

    @Test
    public void backspaceRemovesTheCharacterBeforeTheCaretOrTheSelection() {
        ConsoleFiles.Edit one = ConsolePadLogic.edit("abc", 2, 2, "BSpace");
        assertEquals("ac", one.value);
        assertEquals(1, one.caret);
        ConsoleFiles.Edit none = ConsolePadLogic.edit("abc", 0, 0, "BSpace");
        assertEquals("abc", none.value);
        ConsoleFiles.Edit sel = ConsolePadLogic.edit("abcd", 1, 3, "BSpace");
        assertEquals("ad", sel.value);
        assertEquals(1, sel.caret);
    }

    @Test
    public void controlUErasesFromTheStartToTheCaret() {
        ConsoleFiles.Edit e = ConsolePadLogic.edit("git status", 3, 3, "C-u");
        assertEquals(" status", e.value);
        assertEquals(0, e.caret);
    }

    @Test
    public void onlyTheEndOfTheTextAsksForTheSuggestion() {
        assertTrue(ConsolePadLogic.atEnd("ab", 2, 2));
        assertFalse(ConsolePadLogic.atEnd("ab", 1, 1));
        assertFalse(ConsolePadLogic.atEnd("ab", 0, 2));
    }

    @Test
    public void keysThatDoNotEditAreLeftAlone() {
        assertNull(ConsolePadLogic.edit("ab", 1, 1, "Up"));
        assertNull(ConsolePadLogic.edit("ab", 1, 1, "Enter"));
    }
}
