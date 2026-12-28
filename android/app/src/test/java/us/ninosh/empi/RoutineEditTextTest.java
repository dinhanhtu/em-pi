package us.ninosh.empi;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import org.json.JSONObject;
import org.junit.Test;

public class RoutineEditTextTest {
    @Test
    public void slugKeepsOnlyFileSafeWords() {
        assertEquals("koufu-daily-tasks", RoutineEditText.slug("  Koufu daily  tasks! "));
        assertEquals("a_b", RoutineEditText.slug("_a_b_"));
        assertEquals("", RoutineEditText.slug("!!!"));
        assertEquals(64, RoutineEditText.slug("x".repeat(80)).length());
        assertEquals("x", RoutineEditText.slug("x" + "-".repeat(70)));
    }

    @Test
    public void fixRequestNamesTheFailedStep() throws Exception {
        JSONObject run = new JSONObject("{\"steps\":[{\"id\":\"scan\",\"status\":\"ok\"},{\"id\":\"push\",\"status\":\"failed\"}]}");
        assertEquals("The last run failed at step \"push\": no route\nChange the routine so it does not fail like that.", RoutineEditText.fixRequest("no route", run));
        assertNull(RoutineEditText.fixRequest("", run));
        assertTrue(RoutineEditText.fixRequest("x".repeat(2000), null).length() < 1300);
    }

    @Test
    public void badFileRequestLeavesABlankForARefusedFolder() {
        assertTrue(RoutineEditText.badFileRequest("cwd: /nope is not a folder").endsWith("The project folder is: "));
        assertTrue(RoutineEditText.badFileRequest("bad yaml").endsWith("Change it so em accepts it."));
    }
}
