package us.ninosh.empi;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import java.util.List;
import org.junit.Test;

public class RoutineSessionsTest {
    private static final String JSON = "{\"ok\":true,\"sessions\":["
        + "{\"step\":\"gap\",\"status\":\"done\",\"id\":\"0a6bdf2d\",\"agent\":\"omp\",\"title\":\"(untitled) 0a6bdf2d\",\"needsYou\":null,\"context\":{\"tokens\":138000,\"window\":1000000}},"
        + "{\"step\":\"fix\",\"status\":\"failed\",\"id\":\"b2\",\"agent\":\"claude\",\"title\":\"Fix it\",\"needsYou\":\"rm -rf build\",\"context\":{\"tokens\":900000,\"window\":1000000}},"
        + "{\"step\":\"x\",\"status\":\"done\",\"id\":\"c3\",\"agent\":\"agy\",\"title\":\"agy one\",\"needsYou\":null,\"context\":{\"tokens\":95,\"window\":100}},"
        + "{\"step\":\"y\",\"status\":\"done\",\"id\":\"\",\"title\":\"no id\"}]}";

    @Test
    public void linesNameTheAgentOnlyWhenItIsNotOmp() throws Exception {
        List<RoutineSessions.Session> s = RoutineSessions.parse(JSON);
        assertEquals(3, s.size());
        assertEquals("gap \u00b7 done", s.get(0).line());
        assertEquals("fix \u00b7 failed \u00b7 claude", s.get(1).line());
        assertEquals("rm -rf build", s.get(1).needsYou);
        assertNull(s.get(0).needsYou);
    }

    @Test
    public void compactIsOfferedForAFullContextExceptAgy() throws Exception {
        List<RoutineSessions.Session> s = RoutineSessions.parse(JSON);
        assertTrue(s.get(0).context.contains("14%"));
        assertFalse(s.get(0).canCompact());
        assertTrue(s.get(1).canCompact());
        assertFalse(s.get(2).canCompact());
    }

    @Test
    public void aMissingListIsEmpty() throws Exception {
        assertTrue(RoutineSessions.parse("{\"ok\":true}").isEmpty());
    }
}
