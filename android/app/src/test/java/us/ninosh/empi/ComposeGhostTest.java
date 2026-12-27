package us.ninosh.empi;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

import java.util.Arrays;

public class ComposeGhostTest {
    @Test
    public void aSentSuggestionStaysHiddenForTwoMinutesOnlyForThatPane() {
        ComposeGhost.markSent("%ghost1", "go on", 1000);
        assertTrue(ComposeGhost.wasSent("%ghost1", "go on", 1000 + ComposeGhost.SENT_MS - 1));
        assertFalse(ComposeGhost.wasSent("%ghost1", "go on", 1000 + ComposeGhost.SENT_MS));
        assertFalse(ComposeGhost.wasSent("%ghost2", "go on", 2000));
        assertFalse(ComposeGhost.wasSent("%ghost1", "something else", 2000));
    }

    @Test
    public void theModeNoteDoesNotMakeTheSameSuggestionLookNew() {
        ComposeGhost.markSent("%ghost3", "[mode: chat, under 100 words, answer in English] go on", 1000);
        assertTrue(ComposeGhost.wasSent("%ghost3", "go on", 2000));
    }

    @Test
    public void aSuggestionIsOfferedWithoutItsNote() {
        assertEquals("do it", ComposeGhost.suggestion("[mode: chat, under 100 words, answer in English] do it"));
        assertNull(ComposeGhost.suggestion(null));
        assertNull(ComposeGhost.suggestion("   "));
    }

    @Test
    public void completionTakesTheNewestLongerMessageThatStartsTheSame() {
        assertEquals("hello world", ComposeGhost.complete(Arrays.asList("hello world", "help me"), "hel"));
        assertEquals("help me", ComposeGhost.complete(Arrays.asList("hello world", "help me"), "help"));
    }

    @Test
    public void completionSkipsWhatItCannotShowInOneLine() {
        assertNull(ComposeGhost.complete(Arrays.asList("hello\nworld"), "hel"));
        assertNull(ComposeGhost.complete(Arrays.asList("hello"), "hello"));
        assertNull(ComposeGhost.complete(Arrays.asList("hello"), ""));
    }

    @Test
    public void aNameCompletesIgnoringCaseButOnlyToALongerOne() {
        assertEquals("README", ComposeGhost.completeName(Arrays.asList("docs", "README"), "rea"));
        assertNull(ComposeGhost.completeName(Arrays.asList("README"), "readme"));
        assertNull(ComposeGhost.completeName(Arrays.asList("README"), ""));
    }
}
