package us.ninosh.empi;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;

import org.junit.Test;

public class SseLinesTest {
    @Test
    public void anEventCompletesAtTheBlankLine() {
        SseLines s = new SseLines();
        assertNull(s.feed("data: {\"a\":1}"));
        assertEquals("{\"a\":1}", s.feed(""));
        assertNull(s.feed(""));
    }

    @Test
    public void commentsAndRetryHintsAreIgnoredAndDoNotMakeAnEvent() {
        SseLines s = new SseLines();
        assertNull(s.feed("retry: 3000"));
        assertNull(s.feed(": connected"));
        assertNull(s.feed(""));
        assertNull(s.feed(": ping"));
        assertNull(s.feed(""));
    }

    @Test
    public void severalDataLinesJoinWithANewlineAndOnlyOneLeadingSpaceGoes() {
        SseLines s = new SseLines();
        s.feed("data:one");
        s.feed("data:  two");
        assertEquals("one\n two", s.feed(""));
    }

    @Test
    public void eachEventStartsFresh() {
        SseLines s = new SseLines();
        s.feed("data: a");
        assertEquals("a", s.feed(""));
        s.feed("data: b");
        assertEquals("b", s.feed(""));
    }
}
