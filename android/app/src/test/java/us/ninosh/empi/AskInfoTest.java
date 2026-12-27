package us.ninosh.empi;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import org.json.JSONException;
import org.junit.Test;

public class AskInfoTest {
    @Test
    public void aFormKeepsItsQuestionsOptionsAndTheTextBoxRules() throws JSONException {
        AskInfo a = AskInfo.parse("{\"ask\":{\"id\":\"q1\",\"supported\":true,\"fields\":["
                + "{\"question\":\"Which?\",\"multi\":false,\"other\":true,\"options\":[{\"label\":\"A\",\"description\":\"first\",\"checked\":true,\"disabled\":false},{\"label\":\"B\",\"checked\":false,\"disabled\":true}]},"
                + "{\"question\":\"Name?\",\"hint\":\"Short\",\"options\":[],\"text\":{\"value\":\"x\",\"placeholder\":\"p\",\"pattern\":\"[a-z]+\",\"required\":true,\"minLength\":2,\"maxLength\":9}}]}}");
        assertEquals("q1", a.id);
        assertTrue(a.supported);
        assertFalse(a.isDeck());
        assertEquals(2, a.fields.size());
        AskInfo.Field one = a.fields.get(0);
        assertTrue(one.other);
        assertEquals("first", one.options.get(0).description);
        assertNull(one.options.get(1).description);
        assertTrue(one.options.get(1).disabled);
        assertNull(one.text);
        AskInfo.Box box = a.fields.get(1).text;
        assertEquals("Short", a.fields.get(1).hint);
        assertEquals(2, box.minLength);
        assertEquals(9, box.maxLength);
        assertEquals("p", box.placeholder);
    }

    @Test
    public void noOpenQuestionOrOneWithoutAnIdIsNothingToAnswer() throws JSONException {
        assertNull(AskInfo.parse("{\"ask\":null}"));
        assertNull(AskInfo.parse("{\"ok\":true}"));
        assertNull(AskInfo.parse("{\"ask\":{\"supported\":true,\"fields\":[]}}"));
    }

    @Test
    public void aDeckAndItsStateParseAndAMissingStateStaysNull() throws JSONException {
        AskInfo shown = AskInfo.parse("{\"ask\":{\"id\":\"d1\",\"supported\":true,\"fields\":[],\"deck\":{\"intro\":\"Hi\",\"cards\":[{\"name\":\"c\",\"body\":\"Eat?\",\"yes\":\"Yes\",\"no\":\"No\"}]},"
                + "\"deckState\":{\"index\":0,\"total\":1,\"done\":false,\"tally\":\"1 yes\",\"note\":null}}}");
        assertTrue(shown.isDeck());
        assertEquals("Hi", shown.intro);
        assertEquals("Eat?", shown.cards.get(0).body);
        assertEquals(1, shown.deckState.total);
        assertNull(shown.deckState.note);
        AskInfo hidden = AskInfo.parse("{\"ask\":{\"id\":\"d1\",\"supported\":true,\"fields\":[],\"deck\":{\"intro\":\"\",\"cards\":[]},\"deckState\":null}}");
        assertTrue(hidden.isDeck());
        assertNull(hidden.deckState);
    }

    @Test
    public void aFormThatNeedsTypingIsMarkedUnsupported() throws JSONException {
        assertFalse(AskInfo.parse("{\"ask\":{\"id\":\"q2\",\"supported\":false,\"fields\":[{\"question\":\"Pick\",\"options\":[{\"label\":\"A\"}]}]}}").supported);
    }

    @Test
    public void aReplyFollowsUpOnlyWhenItSaysTheQuestionIsNotDone() throws JSONException {
        String next = "{\"ok\":true,\"done\":false,\"ask\":{\"id\":\"q3\",\"supported\":true,\"fields\":[]}}";
        assertNotNull(AskInfo.following(next));
        assertEquals("q3", AskInfo.following(next).id);
        assertNull(AskInfo.following("{\"ok\":true,\"done\":true}"));
        assertNull(AskInfo.following("{\"ok\":true}"));
        assertTrue(AskInfo.isDone("{\"ok\":true,\"done\":true}"));
        assertFalse(AskInfo.isDone("{\"ok\":true,\"done\":false,\"ask\":null}"));
    }

    @Test
    public void aTextBoxIsRefusedForTheReasonsTheServerWouldGive() throws JSONException {
        AskInfo a = AskInfo.parse("{\"ask\":{\"id\":\"q\",\"supported\":true,\"fields\":["
                + "{\"question\":\"n\",\"options\":[],\"text\":{\"value\":\"\",\"pattern\":\"[a-z]+\",\"required\":true,\"minLength\":3}},"
                + "{\"question\":\"m\",\"options\":[],\"text\":{\"value\":\"\",\"pattern\":\"(\",\"required\":false}}]}}");
        AskInfo.Box strict = a.fields.get(0).text;
        assertEquals("Required", strict.problem(""));
        assertEquals("At least 3 characters", strict.problem("ab"));
        assertEquals("Does not match the format asked for", strict.problem("ab1"));
        assertNull(strict.problem("abc"));
        // the pattern must cover the whole value, as an HTML pattern does
        assertEquals("Does not match the format asked for", strict.problem("abc1"));
        AskInfo.Box loose = a.fields.get(1).text;
        assertNull(loose.problem(""));
        // a pattern that is not a regex is ignored, as the page would
        assertNull(loose.problem("anything"));
    }
}
