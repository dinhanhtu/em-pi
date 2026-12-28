package us.ninosh.empi;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Test;

public class RoutineFlowTest {
    private static final long T0 = 1_000_000_000_000L;
    private static final String PLAN = "[{\"id\":\"scan\",\"kind\":\"run\",\"timeout\":\"30m\",\"retries\":2,\"what\":\"look\"},"
        + "{\"id\":\"fix\",\"kind\":\"loop\",\"timeout\":\"\",\"steps\":[{\"id\":\"review\",\"kind\":\"run\",\"on_error\":\"continue\"}]},"
        + "{\"id\":\"push\",\"kind\":\"gate\"}]";
    private static final String RUN = "{\"steps\":["
        + "{\"id\":\"scan\",\"status\":\"done\",\"began\":" + T0 + ",\"took\":600000,\"items\":3},"
        + "{\"id\":\"fix#0/review\",\"status\":\"done\",\"began\":" + (T0 + 600000) + ",\"took\":120000},"
        + "{\"id\":\"fix#1/review\",\"status\":\"failed\",\"error\":\"boom\",\"began\":" + (T0 + 720000) + ",\"took\":60000},"
        + "{\"id\":\"fix#x/review\",\"status\":\"done\"}]}";

    private static List<RoutineFlow.Node> nodes(String running) throws Exception {
        return RoutineFlow.nodes(new JSONArray(PLAN), new JSONObject(RUN), running);
    }

    @Test
    public void aStepTheRunNeverReachedIsNotReachedAndThePlainPlanHasNoState() throws Exception {
        List<RoutineFlow.Node> n = nodes(null);
        assertEquals("todo", n.get(3).state);
        assertEquals("plan", RoutineFlow.nodes(new JSONArray(PLAN), null, null).get(0).state);
        assertEquals("gate \u00b7 not reached", n.get(3).kindLine());
        assertFalse(n.get(3).hasOutput());
    }

    @Test
    public void aLoopBodyStepSumsItsPassesAndTheWorstPassWins() throws Exception {
        RoutineFlow.Node body = nodes(null).get(2);
        assertEquals("review", body.id);
        assertEquals(2, body.ids.size());
        assertEquals("failed", body.state);
        assertEquals("boom", body.error);
        assertEquals("carries on \u00b7 2 passes \u00b7 took 3m", body.facts);
        assertEquals("\u2717", body.mark());
    }

    @Test
    public void factsNameLimitsItemsAndTime() throws Exception {
        RoutineFlow.Node scan = nodes(null).get(0);
        assertEquals("30m \u00b7 2 retries \u00b7 3 items \u00b7 took 10m", scan.facts);
        assertEquals("done", scan.state);
        assertEquals(Long.valueOf(T0 + 600000), scan.ended);
    }

    @Test
    public void theRunningStepIsMarkedAndAFlowBodyStepIsNamedWithItsParent() throws Exception {
        assertEquals("running", nodes("scan").get(0).state);
        assertEquals("running", nodes("fix/review").get(2).state);
        assertEquals("\u25cf", nodes("scan").get(0).mark());
    }

    @Test
    public void barsAreShareOfTheRunSpanAndAStepStillRunningReachesTheEnd() throws Exception {
        List<RoutineFlow.Node> n = nodes("fix/review");
        // the loop body step has no end while it runs; the run has no end, so now is the end
        List<RoutineFlow.Bar> bars = RoutineFlow.bars(n, T0, null, T0 + 1_000_000);
        assertEquals(2, bars.size());
        assertEquals(0, bars.get(0).left, 0.001);
        assertEquals(60, bars.get(0).width, 0.001);
        assertEquals("scan \u00b7 done \u00b7 10m", bars.get(0).line());
        assertTrue(bars.get(1).left + bars.get(1).width <= 100.0001);
    }
}
