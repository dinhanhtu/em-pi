package us.ninosh.empi;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Test;

public class WordingPromptsTest {
    @Test
    public void sendsASystemInstructionThenTheSelectedTextUntouched() throws Exception {
        JSONArray m = new JSONObject(WordingPrompts.body(WordingPrompts.Kind.TRANSLATE, "Xin chào \"bạn\"\nline 2")).getJSONArray("messages");
        assertEquals(2, m.length());
        assertEquals("system", m.getJSONObject(0).getString("role"));
        assertTrue(m.getJSONObject(0).getString("content").contains(WordingPrompts.TARGET_LANGUAGE));
        assertEquals("Xin chào \"bạn\"\nline 2", m.getJSONObject(1).getString("content"));
    }

    @Test
    public void aLongSelectionIsCutInsteadOfRefused() throws Exception {
        String text = "a".repeat(WordingPrompts.MAX_CHARS + 500);
        JSONArray m = new JSONObject(WordingPrompts.body(WordingPrompts.Kind.IMPROVE, text)).getJSONArray("messages");
        assertEquals(WordingPrompts.MAX_CHARS, m.getJSONObject(1).getString("content").length());
    }

    @Test
    public void eachKindHasItsOwnInstruction() {
        assertTrue(!WordingPrompts.system(WordingPrompts.Kind.IMPROVE).equals(WordingPrompts.system(WordingPrompts.Kind.REPLY)));
        assertTrue(!WordingPrompts.system(WordingPrompts.Kind.TRANSLATE).equals(WordingPrompts.system(WordingPrompts.Kind.REPLY)));
    }
}
