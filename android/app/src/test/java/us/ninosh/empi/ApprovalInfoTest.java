package us.ninosh.empi;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;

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
    public void noDialogOrAnUnsafeIdMeansNothingToAnswer() throws JSONException {
        assertNull(ApprovalInfo.parse("{\"ok\":true,\"approval\":null}"));
        assertNull(ApprovalInfo.parse("{\"approval\":{\"question\":\"q\",\"id\":\"x\\\",\\\"y\",\"options\":[\"Yes\",\"No\"]}}"));
        assertNull(ApprovalInfo.parse("{\"approval\":{\"question\":\"q\",\"id\":\"abc123\",\"options\":[]}}"));
    }
}
