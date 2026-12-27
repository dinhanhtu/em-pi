package us.ninosh.empi;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

import java.util.Arrays;
import java.util.List;
import org.junit.Test;

public class SpeakTextTest {
    @Test
    public void markdownBecomesWordsAndCodeIsNamed() {
        String md = "# Title\n\nSome **bold** and `code` and [a link](http://x.y) see https://foo.bar/baz.\n\n- one\n1. two\n> quoted\n\n```js\nlet x = 1;\n```\nDone \uD83D\uDE00 ok";
        assertEquals("Title. Some bold and code and a link see link. one. two. quoted. Code block omitted. Done ok", SpeakText.spoken(md));
    }

    @Test
    public void anUnclosedCodeFenceSwallowsTheRest() {
        assertEquals("Intro. Code block omitted.", SpeakText.spoken("Intro\n```\nunterminated code"));
    }

    @Test
    public void aTableReadsAsCommaSeparatedCellsWithoutItsDividerRow() {
        assertEquals(", a , b , , 1 , 2 ,", SpeakText.spoken("| a | b |\n|---|---|\n| 1 | 2 |"));
    }

    @Test
    public void nothingSpeakableLeavesNothing() {
        assertEquals("", SpeakText.spoken(" \t "));
    }

    @Test
    public void aLongTextIsCutAfterASentenceAndLosesNothing() {
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < 30; i++) sb.append("Sentence number ").append(i).append(" is here. ");
        String text = sb.toString().trim();
        List<String> parts = SpeakText.chunks(text, 100);
        for (String part : parts) {
            assertTrue(part.length() <= 100);
            assertTrue(part.endsWith("."));
        }
        assertEquals(text, String.join(" ", parts));
    }

    @Test
    public void aTextWithNoSpaceIsCutHard() {
        assertEquals(Arrays.asList(100, 100, 50), lengths(SpeakText.chunks(String.join("", java.util.Collections.nCopies(250, "x")), 100)));
    }

    @Test
    public void theHostVoiceStartsWithTheFirstSentenceAlone() {
        assertEquals(Arrays.asList("Hi. This is the second sentence here.", "And more words follow."), SpeakText.pieces("Hi. This is the second sentence here. And more words follow."));
        assertEquals(Arrays.asList("Hello there, friend.", "Second."), SpeakText.pieces("Hello there, friend. Second."));
        assertEquals(Arrays.asList("no full stop at all"), SpeakText.pieces("no full stop at all"));
    }

    private static List<Integer> lengths(List<String> parts) {
        Integer[] out = new Integer[parts.size()];
        for (int i = 0; i < out.length; i++) out[i] = parts.get(i).length();
        return Arrays.asList(out);
    }
}
