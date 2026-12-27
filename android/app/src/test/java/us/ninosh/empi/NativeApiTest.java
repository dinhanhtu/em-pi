package us.ninosh.empi;

import static org.junit.Assert.assertEquals;

import org.junit.Test;

public class NativeApiTest {
    @Test
    public void aRefusalShowsTheServersOwnWords() {
        assertEquals("That question is no longer on screen.", NativeApi.refusal(409, "{\"ok\":false,\"error\":\"That question is no longer on screen.\"}"));
        assertEquals("Sign in again", NativeApi.refusal(401, "{\"error\":\"unauthorized\"}"));
        assertEquals("Server answered 502", NativeApi.refusal(502, "<html>Bad gateway</html>"));
        assertEquals("Server answered 500", NativeApi.refusal(500, ""));
    }
}
