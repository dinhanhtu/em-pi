package us.ninosh.empi;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;

import org.junit.Test;

public class ShareTextTest {
    @Test
    public void emptyTextIsNotShared() {
        assertNull(ShareText.clip(null));
        assertNull(ShareText.clip(""));
    }

    @Test
    public void shortTextIsUnchanged() {
        assertEquals("a\nb", ShareText.clip("a\nb"));
    }

    @Test
    public void longTextKeepsItsEnd() {
        String text = "x".repeat(ShareText.MAX) + "tail";
        String clipped = ShareText.clip(text);
        assertEquals(ShareText.MAX, clipped.length());
        assertEquals("tail", clipped.substring(clipped.length() - 4));
    }
}
