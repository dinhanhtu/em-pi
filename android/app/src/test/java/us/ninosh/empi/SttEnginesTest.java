package us.ninosh.empi;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.json.JSONObject;
import org.junit.Test;

public class SttEnginesTest {
    private static SttEngines host(String json) throws Exception {
        return new SttEngines(new JSONObject(json));
    }

    @Test
    public void tinyasrIsTheDefaultWhenNothingIsChosen() throws Exception {
        assertEquals("tinyasr", host("{\"tinyasr\":true,\"whisper\":true,\"gemini\":true}").use(""));
        assertEquals("whisper", host("{\"tinyasr\":false,\"whisper\":true,\"gemini\":true}").use(""));
    }

    @Test
    public void aChoiceTheHostCannotRunIsReplacedNotSent() throws Exception {
        assertEquals("tinyasr", host("{\"tinyasr\":true,\"whisper\":false}").use("whisper"));
        assertEquals("gemini", host("{\"tinyasr\":true,\"gemini\":true}").use("gemini"));
    }

    @Test
    public void switchCyclesThroughWhatIsOfferedAndWraps() throws Exception {
        SttEngines all = host("{\"tinyasr\":true,\"whisper\":true,\"gemini\":true}");
        assertEquals("whisper", all.next("tinyasr"));
        assertEquals("gemini", all.next("whisper"));
        assertEquals("tinyasr", all.next("gemini"));
    }

    @Test
    public void switchShowsOnlyWithAChoiceAndMicOnlyWithAnEngine() throws Exception {
        assertFalse(host("{\"tinyasr\":true}").canSwitch());
        assertTrue(host("{\"tinyasr\":true,\"whisper\":true}").canSwitch());
        assertFalse(new SttEngines(null).any());
        assertEquals("", new SttEngines(null).use("whisper"));
    }
}
