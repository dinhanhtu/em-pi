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

    @Test
    public void aRoutineQuestionButtonNamesTheOptionItChooses() {
        assertTrue(Answers.isGate("gate:approve"));
        assertTrue(Answers.isGate("gate:PKF-12"));
        for (String a : new String[] {null, "", "gate:", "gate", "approve", "gates:x", "gate:" + "x".repeat(121)}) assertFalse(String.valueOf(a), Answers.isGate(a));
        assertFalse(Answers.known("gate:approve")); // a pane button list does not take it
        assertEquals("{\"selected\":[\"approve\"]}", Answers.gateBody("gate:approve"));
        assertEquals("{\"selected\":[\"a\\\"b\"]}", Answers.gateBody("gate:a\"b")); // quoted, never spliced in
    }

    @Test
    public void aQuestionIdIsSafeInAPathAsItStands() {
        assertEquals("/api/gates/jira-triage-2026-12-07@0900-pick/answer", Answers.gatePath("jira-triage-2026-12-07@0900-pick"));
        assertTrue(Answers.validGateId("daily-2026-12-07-go"));
        for (String id : new String[] {null, "", "a/b", "..%2f", "a b", "a?x=1", "x".repeat(121)}) assertFalse(String.valueOf(id), Answers.validGateId(id));
    }

    @Test
    public void aGateButtonShowsItsOwnLabelAndTheResultNamesIt() {
        assertEquals("Approve", Answers.label("gate:approve", "Approve"));
        assertEquals("Answer", Answers.label("gate:x", "  "));
        assertEquals(30, Answers.label("gate:x", "y".repeat(80)).length());
        assertEquals("Yes", Answers.label("yes", "ignored"));
        assertEquals("Answered: Deny.", Answers.done("gate:deny", "Deny"));
        assertEquals("Answered: deny.", Answers.done("gate:deny", null));
        assertEquals("Approved.", Answers.done("approve"));
    }
}
