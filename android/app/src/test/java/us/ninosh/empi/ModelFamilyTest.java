package us.ninosh.empi;

import static org.junit.Assert.assertEquals;

import org.junit.Test;

public class ModelFamilyTest {
    @Test
    public void namesFallIntoTheirFamily() {
        assertEquals("sonnet", PaneHeadFormat.modelFamily("sonnet-4-6"));
        assertEquals("opus", PaneHeadFormat.modelFamily("opus-4-1"));
        assertEquals("haiku", PaneHeadFormat.modelFamily("haiku-4-5"));
        assertEquals("gemini", PaneHeadFormat.modelFamily("gemini-2.5-pro"));
        assertEquals("gpt", PaneHeadFormat.modelFamily("gpt-5"));
        assertEquals("gpt", PaneHeadFormat.modelFamily("o3-mini"));
        assertEquals("other", PaneHeadFormat.modelFamily("qwen3-coder"));
    }
}
