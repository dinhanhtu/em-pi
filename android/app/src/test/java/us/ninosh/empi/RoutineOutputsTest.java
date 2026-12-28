package us.ninosh.empi;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

import java.util.List;

public class RoutineOutputsTest {
    @Test
    public void eachStepKeepsItsTextAndSaysWhenOnlyTheEndOfItIsHere() throws Exception {
        List<RoutineOutputs.Out> out = RoutineOutputs.parse("{\"ok\":true,\"steps\":[{\"id\":\"scan\",\"status\":\"done\",\"text\":\"3 tickets\\n\",\"truncated\":false},"
            + "{\"id\":\"fix\",\"status\":\"failed\",\"text\":\"boom\",\"truncated\":true}]}");
        assertEquals(2, out.size());
        assertEquals("scan \u00b7 done", out.get(0).heading());
        assertEquals("3 tickets\n", out.get(0).text);
        assertEquals("fix \u00b7 failed \u00b7 last part", out.get(1).heading());
        assertTrue(out.get(1).truncated);
        assertTrue(RoutineOutputs.parse("{\"ok\":true,\"steps\":[]}").isEmpty());
    }
}
