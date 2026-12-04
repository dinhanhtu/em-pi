package us.ninosh.empi;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

public class AnswersTest {
    @Test
    public void onlyTheFourButtonsAreKnown() {
        for (String a : new String[] {"yes", "no", "approve", "deny"}) assertTrue(a, Answers.known(a));
        for (String a : new String[] {"", "Yes", "always", "approve ", null}) assertFalse(String.valueOf(a), Answers.known(a));
    }

    @Test
    public void approvalsGoToTheApprovalRouteWithTheirDialogId() {
        assertEquals("/approval", Answers.path("approve"));
        assertEquals("/answer", Answers.path("yes"));
        assertEquals("{\"id\":\"3fa91c0d2e77\",\"choice\":\"deny\"}", Answers.body("deny", "3fa91c0d2e77", null));
        assertEquals("{\"answer\":\"no\"}", Answers.body("no", null, null));
    }

    @Test
    public void aDialogIdIsHexOnly() {
        assertTrue(Answers.validApprovalId("3fa91c0d2e77"));
        assertFalse(Answers.validApprovalId(null));
        assertFalse(Answers.validApprovalId(""));
        assertFalse(Answers.validApprovalId("3fa91\",\"x\":\""));
        assertFalse(Answers.validApprovalId("ABCDEF123456"));
    }

    @Test
    public void aReplyIsQuotedAndKeepsItsDialogIdOnlyWhenValid() {
        assertEquals("{\"text\":\"use \\\"ls\\\" instead\"}", Answers.body("reply", null, "use \"ls\" instead"));
        assertEquals("{\"text\":\"ok\",\"id\":\"3fa91c0d2e77\"}", Answers.body("reply", "3fa91c0d2e77", "ok"));
        assertEquals("{\"text\":\"ok\"}", Answers.body("reply", "x\",\"y", "ok"));
        assertEquals("/reply", Answers.path("reply"));
        assertTrue(Answers.known("reply"));
    }

    @Test
    public void quoteEscapesWhatBreaksJson() {
        assertEquals("\"a\\\\b\"", Answers.quote("a\\b"));
        assertEquals("\"line1\\nline2\\t\\r\"", Answers.quote("line1\nline2\t\r"));
        assertEquals("\"\\u0001\"", Answers.quote("\u0001"));
        assertEquals("\"caf\u00e9 \u2713\"", Answers.quote("caf\u00e9 \u2713"));
    }
}
