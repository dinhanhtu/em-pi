package us.ninosh.empi;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import org.json.JSONException;
import org.junit.Test;

public class ApprovalInfoTest {
    @Test
    public void approvalRowsMapToTheChoicesTheServerKnows() throws JSONException {
        ApprovalInfo a = ApprovalInfo.parse("{\"ok\":true,\"approval\":{\"kind\":\"numbered\",\"question\":\"Run it?\",\"id\":\"abc123def0\",\"options\":[\"Yes\",\"Yes, always\",\"No, and tell it what to do\"]}}");
        assertEquals("{\"id\":\"abc123def0\",\"choice\":\"approve\"}", a.body(0));
        assertEquals("{\"id\":\"abc123def0\",\"choice\":1}", a.body(1));
        assertEquals("{\"id\":\"abc123def0\",\"choice\":\"deny\"}", a.body(2));
    }

    @Test
    public void aDenyRowInTheMiddleIsStillDenyAndTheRowsAfterItAreNumbered() throws JSONException {
        ApprovalInfo a = ApprovalInfo.parse("{\"approval\":{\"question\":\"Run it?\",\"id\":\"abc123\",\"options\":[\"Yes\",\"No\",\"Always allow\"]}}");
        assertEquals("{\"id\":\"abc123\",\"choice\":\"deny\"}", a.body(1));
        assertEquals("{\"id\":\"abc123\",\"choice\":2}", a.body(2));
    }

    @Test
    public void aCommandPreviewIsCutOnlyWhenItIsLong() throws JSONException {
        assertFalse(ApprovalInfo.parse("{\"approval\":{\"question\":\"q\",\"detail\":\"ls -la\",\"id\":\"abc123\",\"options\":[\"Yes\"]}}").longDetail());
        assertTrue(ApprovalInfo.parse("{\"approval\":{\"question\":\"q\",\"detail\":\"a\\nb\\nc\\nd\\ne\\nf\\ng\\nh\\ni\",\"id\":\"abc123\",\"options\":[\"Yes\"]}}").longDetail());
        assertTrue(ApprovalInfo.parse("{\"approval\":{\"question\":\"q\",\"detail\":\"" + "x".repeat(401) + "\",\"id\":\"abc123\",\"options\":[\"Yes\"]}}").longDetail());
    }

    @Test
    public void aBareYesNoQuestionIsRecognisedOnlyAtTheEndOfTheScreen() {
        assertTrue(ApprovalInfo.wantsYesNo("Overwrite config? (y/n)"));
        assertTrue(ApprovalInfo.wantsYesNo("Continue [Y/N]\n\n"));
        assertTrue(ApprovalInfo.wantsYesNo("Proceed y/n?"));
        assertFalse(ApprovalInfo.wantsYesNo("see phony/nothing here"));
        assertFalse(ApprovalInfo.wantsYesNo(null));
        // the ninth non-empty line from the end has scrolled out of the question's reach
        assertFalse(ApprovalInfo.wantsYesNo("Delete it? (y/n)\n1\n2\n3\n4\n5\n6\n7\n8"));
        assertTrue(ApprovalInfo.wantsYesNo("Delete it? (y/n)\n\n1\n2\n3\n4\n5\n6\n7"));
    }

    @Test
    public void noDialogOrAnUnsafeIdMeansNothingToAnswer() throws JSONException {
        assertNull(ApprovalInfo.parse("{\"ok\":true,\"approval\":null}"));
        assertNull(ApprovalInfo.parse("{\"approval\":{\"question\":\"q\",\"id\":\"x\\\",\\\"y\",\"options\":[\"Yes\",\"No\"]}}"));
        assertNull(ApprovalInfo.parse("{\"approval\":{\"question\":\"q\",\"id\":\"abc123\",\"options\":[]}}"));
    }
}
