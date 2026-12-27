package us.ninosh.empi;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import org.json.JSONException;
import org.junit.Test;

public class AskDraftTest {
    private static AskInfo form(String fields) throws JSONException {
        return AskInfo.parse("{\"ask\":{\"id\":\"q1\",\"supported\":true,\"fields\":" + fields + "}}");
    }

    private static final String RADIO = "{\"question\":\"Which?\",\"other\":true,\"options\":["
            + "{\"label\":\"A\",\"checked\":true,\"disabled\":false},{\"label\":\"B\",\"checked\":true,\"disabled\":false},{\"label\":\"C\",\"checked\":true,\"disabled\":true}]}";
    private static final String CHECKS = "{\"question\":\"Which?\",\"multi\":true,\"options\":["
            + "{\"label\":\"A\",\"checked\":true,\"disabled\":false},{\"label\":\"B\",\"checked\":true,\"disabled\":false},{\"label\":\"C\",\"checked\":true,\"disabled\":true}]}";

    @Test
    public void startingPicksFollowTheTerminalButNeverATickedDisabledRow() throws JSONException {
        AskDraft radio = new AskDraft(form("[" + RADIO + "]"));
        assertFalse(radio.picked(0, 0));
        assertTrue(radio.picked(0, 1));
        assertFalse(radio.picked(0, 2));
        AskDraft checks = new AskDraft(form("[" + CHECKS + "]"));
        assertTrue(checks.picked(0, 0));
        assertTrue(checks.picked(0, 1));
        assertFalse(checks.picked(0, 2));
    }

    @Test
    public void aRadioPickAndATypedAnswerReplaceEachOther() throws JSONException {
        AskDraft d = new AskDraft(form("[" + RADIO + "]"));
        d.type(0, "  my own  ");
        assertFalse(d.picked(0, 1));
        assertEquals("{\"id\":\"q1\",\"answers\":[[]],\"others\":[\"my own\"]}", d.body());
        d.choose(0, 0);
        assertEquals("", d.typed(0));
        assertEquals("{\"id\":\"q1\",\"answers\":[[0]],\"others\":[null]}", d.body());
    }

    @Test
    public void checkboxesToggleAndTypingKeepsTheTicks() throws JSONException {
        AskDraft d = new AskDraft(form("[" + CHECKS + "]"));
        d.choose(0, 0);
        d.type(0, "extra");
        assertFalse(d.picked(0, 0));
        assertTrue(d.picked(0, 1));
        assertEquals("{\"id\":\"q1\",\"answers\":[[1]],\"others\":[\"extra\"]}", d.body());
        d.choose(0, 0);
        assertEquals("{\"id\":\"q1\",\"answers\":[[1,0]],\"others\":[\"extra\"]}", d.body());
    }

    @Test
    public void sendIsReadyOnlyWhenEveryQuestionHasAnAnswer() throws JSONException {
        AskDraft d = new AskDraft(form("[{\"question\":\"a\",\"options\":[{\"label\":\"A\",\"checked\":false}]},"
                + "{\"question\":\"b\",\"options\":[{\"label\":\"B\",\"checked\":false}],\"other\":true}]"));
        assertFalse(d.ready());
        d.choose(0, 0);
        assertFalse(d.ready());
        d.type(1, "   ");
        assertFalse(d.ready());
        d.type(1, "mine");
        assertTrue(d.ready());
    }

    @Test
    public void aTextBoxAlwaysSendsItsValueAndHoldsItselfToItsRules() throws JSONException {
        AskDraft d = new AskDraft(form("[{\"question\":\"Name?\",\"options\":[],\"text\":{\"value\":\"\",\"required\":true,\"minLength\":3}}]"));
        assertFalse(d.ready());
        assertNull(d.problem(0));
        d.type(0, "ab");
        assertEquals("At least 3 characters", d.problem(0));
        assertFalse(d.ready());
        d.type(0, " abc ");
        assertTrue(d.ready());
        assertEquals("{\"id\":\"q1\",\"answers\":[[]],\"others\":[\"abc\"]}", d.body());
        AskDraft optional = new AskDraft(form("[{\"question\":\"Name?\",\"options\":[],\"text\":{\"value\":\"\",\"required\":false}}]"));
        assertTrue(optional.ready());
        assertEquals("{\"id\":\"q1\",\"answers\":[[]],\"others\":[\"\"]}", optional.body());
    }

    @Test
    public void aDeckTapCarriesItsNoteOnlyWhenOneIsGiven() {
        assertEquals("{\"id\":\"d\",\"deck\":{\"index\":2,\"action\":\"yes\"}}", AskDraft.deckBody("d", 2, "yes", null));
        assertEquals("{\"id\":\"d\",\"deck\":{\"index\":0,\"action\":\"skip\",\"note\":\"say \\\"hi\\\"\"}}", AskDraft.deckBody("d", 0, "skip", "say \"hi\""));
    }
}
