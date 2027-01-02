package us.ninosh.empi;

import static org.junit.Assert.assertEquals;

import org.json.JSONObject;
import org.junit.Test;

public class WordingCallTest {
    @Test
    public void aToneAloneSendsNoLanguage() throws Exception {
        JSONObject sent = new JSONObject(WordingCall.body("hi there", "casual", null));
        assertEquals("hi there", sent.getString("text"));
        assertEquals("casual", sent.getString("tone"));
        assertEquals(false, sent.has("language"));
    }

    @Test
    public void translatingSendsTheLanguageAndKeepsVietnameseMarks() throws Exception {
        JSONObject sent = new JSONObject(WordingCall.body("Báo cáo", "neutral", "English"));
        assertEquals("English", sent.getString("language"));
        assertEquals("Báo cáo", sent.getString("text"));
    }
}
