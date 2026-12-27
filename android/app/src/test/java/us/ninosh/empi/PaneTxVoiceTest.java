package us.ninosh.empi;

import static org.junit.Assert.assertEquals;

import org.junit.Test;

public class PaneTxVoiceTest {
    private static PaneTxVoice.Vi translated(boolean on) {
        PaneTxVoice.Vi vi = new PaneTxVoice.Vi();
        vi.on = on;
        vi.from = "hello";
        vi.text = "xin chao";
        return vi;
    }

    @Test
    public void showsTheTranslationOnlyWhileOnAndForTheTextItCameFrom() {
        assertEquals("xin chao", translated(true).shown("hello"));
        assertEquals("hello", translated(false).shown("hello"));
        // the message grew after it was translated: English until the new text is translated
        assertEquals("hello there", translated(true).shown("hello there"));
    }
}
