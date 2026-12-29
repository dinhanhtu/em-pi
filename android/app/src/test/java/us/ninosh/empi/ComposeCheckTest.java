package us.ninosh.empi;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;

import org.junit.Test;

import java.util.List;

public class ComposeCheckTest {
    private static final String ANSWER = "{\"issues\":[{\"original\":\"I have went\",\"suggestion\":\"I have gone\",\"reason\":\"past participle\",\"severity\":\"error\"},"
        + "{\"original\":\"\",\"suggestion\":\"x\"},{\"original\":\"teh\",\"suggestion\":\"the\"}]}";

    @Test
    public void theRoutesIssuesAreReadAndOneWithNoWordsToFindIsLeftOut() throws Exception {
        List<ComposeCheck.Issue> found = ComposeCheck.parse(ANSWER);
        assertEquals(2, found.size());
        assertEquals("I have went \u2192 I have gone", ComposeCheck.label(found.get(0)).replace("error  ", ""));
        assertEquals("error  I have went \u2192 I have gone", ComposeCheck.label(found.get(0)));
        assertEquals("teh \u2192 the", ComposeCheck.label(found.get(1)));
        assertEquals(0, ComposeCheck.parse("{}").size());
    }

    @Test
    public void aFixReplacesOnlyTheFirstOccurrenceAndNothingWhenTheWordsAreGone() throws Exception {
        ComposeCheck.Issue i = ComposeCheck.parse(ANSWER).get(1);
        assertEquals("the cat and teh dog", ComposeCheck.apply("teh cat and teh dog", i));
        assertNull(ComposeCheck.apply("the cat", i));
    }

    @Test
    public void onlyIssuesWhoseWordsAreStillInTheDraftStay() throws Exception {
        List<ComposeCheck.Issue> found = ComposeCheck.parse(ANSWER);
        assertEquals(1, ComposeCheck.stillThere(found, "fix teh bug").size());
        assertEquals(0, ComposeCheck.stillThere(found, "fix the bug").size());
    }

    @Test
    public void theBodyQuotesTheDraft() {
        assertEquals("{\"text\":\"say \\\"hi\\\"\\nbye\"}", ComposeCheck.body("say \"hi\"\nbye"));
    }
}
