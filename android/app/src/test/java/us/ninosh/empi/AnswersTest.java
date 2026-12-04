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
        assertEquals("{\"id\":\"3fa91c0d2e77\",\"choice\":\"deny\"}", Answers.body("deny", "3fa91c0d2e77"));
        assertEquals("{\"answer\":\"no\"}", Answers.body("no", null));
    }

    @Test
    public void aDialogIdIsHexOnly() {
        assertTrue(Answers.validApprovalId("3fa91c0d2e77"));
        assertFalse(Answers.validApprovalId(null));
        assertFalse(Answers.validApprovalId(""));
        assertFalse(Answers.validApprovalId("3fa91\",\"x\":\""));
        assertFalse(Answers.validApprovalId("ABCDEF123456"));
    }
}
