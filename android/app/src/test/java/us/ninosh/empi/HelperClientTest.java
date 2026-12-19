package us.ninosh.empi;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;
import static org.junit.Assert.fail;

import java.io.IOException;

import org.junit.Test;

public class HelperClientTest {
    private static String failure(int status, String json) {
        try {
            HelperClient.parse(status, json);
            fail("expected a refusal");
            return null;
        } catch (IOException e) {
            return e.getMessage();
        }
    }

    @Test
    public void takesTheModelText() throws Exception {
        assertEquals("Hello", HelperClient.parse(200, "{\"content\":\"  Hello\\n\"}"));
    }

    @Test
    public void showsTheHelpersOwnReasonWhenItRefuses() {
        assertEquals("Unauthorized: missing or invalid X-Reply-Token", failure(401, "{\"error\":\"Unauthorized: missing or invalid X-Reply-Token\"}"));
    }

    @Test
    public void anEmptyAnswerIsAFailureNotABlankResult() {
        assertTrue(failure(200, "{\"content\":\"  \"}").contains("nothing"));
    }

    @Test
    public void aProxyErrorPageDoesNotCrashTheParser() {
        assertEquals("helper answered 502", failure(502, "<html>Bad gateway</html>"));
    }
}
