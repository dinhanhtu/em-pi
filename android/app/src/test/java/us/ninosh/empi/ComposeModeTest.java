package us.ninosh.empi;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

public class ComposeModeTest {
    @Test
    public void splitKeepsLeadingFileReferencesInFrontOfTheBody() {
        ComposeMode.Split s = ComposeMode.split("@/tmp/a.png [mode: explain, answer in English] why is it red");
        assertEquals("explain", s.mode);
        assertEquals("@/tmp/a.png why is it red", s.body);
    }

    @Test
    public void splitUnderstandsTheChipOlderMessagesStartWith() {
        ComposeMode.Split s = ComposeMode.split("\u25cf Chat hello there");
        assertEquals("chat", s.mode);
        assertEquals("hello there", s.body);
    }

    @Test
    public void textWithoutAModeIsLeftWhole() {
        ComposeMode.Split s = ComposeMode.split("Chatty words");
        assertNull(s.mode);
        assertEquals("Chatty words", s.body);
    }

    @Test
    public void withReplacesAnEarlierNoteInsteadOfStackingTwo() {
        String out = ComposeMode.with("[mode: explain, answer in English] fix it", ComposeMode.ROUTINE);
        assertTrue(out.startsWith("[mode: routine"));
        assertTrue(out.endsWith(" fix it"));
        assertEquals(1, out.split("\\[mode:", -1).length - 1);
    }

    @Test
    public void slashAndShellCommandsAndEmptyTextGoAsTheyAre() {
        assertEquals("/compact", ComposeMode.with("/compact", ComposeMode.CHAT));
        assertEquals("!ls", ComposeMode.with("!ls", ComposeMode.CHAT));
        assertEquals("", ComposeMode.with("", ComposeMode.CHAT));
    }

    @Test
    public void anUnknownStoredModeIsChat() {
        assertEquals(ComposeMode.CHAT, ComposeMode.valid("shouting"));
        assertEquals(ComposeMode.CHAT, ComposeMode.valid(null));
        assertEquals(ComposeMode.ROUTINE, ComposeMode.valid("routine"));
    }

    @Test
    public void closingNoteWordsAreDroppedFromASuggestion() {
        assertEquals("do it", ComposeMode.withoutNoteWords("do it, under 100 words."));
        assertEquals("explain more", ComposeMode.withoutNoteWords("explain more"));
    }
}
