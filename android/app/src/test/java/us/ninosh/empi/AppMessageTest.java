package us.ninosh.empi;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import org.json.JSONObject;
import org.junit.Test;

public class AppMessageTest {
    @Test
    public void parsesARequestWithAndWithoutAnId() throws Exception {
        AppMessage ask = AppMessage.parse("{\"id\":7,\"op\":\"rec.start\",\"args\":[]}");
        assertEquals(Long.valueOf(7), ask.id);
        assertEquals("rec.start", ask.op);
        AppMessage tell = AppMessage.parse("{\"op\":\"speech.speak\",\"args\":[\"hi\",\"en-US\",false,\"s1\",\"\"]}");
        assertNull(tell.id);
        assertEquals("hi", tell.args.getString(0));
        assertEquals(0, AppMessage.parse("{\"op\":\"shared.clear\"}").args.length());
    }

    @Test
    public void refusesWhatIsNotARequest() {
        assertNull(AppMessage.parse(null));
        assertNull(AppMessage.parse("not json"));
        assertNull(AppMessage.parse("[]"));
        assertNull(AppMessage.parse("{\"id\":1}"));
        assertNull(AppMessage.parse("{\"op\":\"\"}"));
    }

    @Test
    public void onlyTheMainFrameOfThePairedServerIsAllowed() {
        assertTrue(AppMessage.allowed("http://100.64.0.2:4790", "http://100.64.0.2:4790", true));
        assertTrue(AppMessage.allowed("https://Dash.Example", "https://dash.example", true));
        assertFalse(AppMessage.allowed("http://100.64.0.2:4790", "http://100.64.0.2:4790", false));
        assertFalse(AppMessage.allowed("null", "http://100.64.0.2:4790", true)); // a sandboxed frame has an opaque origin
        assertFalse(AppMessage.allowed("http://100.64.0.2:50103", "http://100.64.0.2:4790", true)); // another port, such as the terminal
        assertFalse(AppMessage.allowed("http://100.64.0.2:4790", null, true)); // not paired
    }

    @Test
    public void answersCarryTheRequestIdAndEscapeTheirText() throws Exception {
        AppMessage ask = AppMessage.parse("{\"id\":3,\"op\":\"notify.get\"}");
        JSONObject ok = new JSONObject(ask.ok(true));
        assertEquals(3, ok.getInt("id"));
        assertTrue(ok.getBoolean("ok"));
        assertTrue(ok.getBoolean("value"));
        assertTrue(new JSONObject(ask.ok(null)).isNull("value"));
        JSONObject no = new JSONObject(ask.fail("say \"no\"\n"));
        assertFalse(no.getBoolean("ok"));
        assertEquals("say \"no\"\n", no.getString("error"));
    }

    @Test
    public void speechEventsNameTheUtterance() throws Exception {
        JSONObject e = new JSONObject(AppMessage.event("speech", "done", "s12"));
        assertNotNull(e);
        assertEquals("speech", e.getString("event"));
        assertEquals("done", e.getString("type"));
        assertEquals("s12", e.getString("id"));
    }
}
