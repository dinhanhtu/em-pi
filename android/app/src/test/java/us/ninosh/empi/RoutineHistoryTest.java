package us.ninosh.empi;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import org.json.JSONObject;
import org.junit.Test;

import java.time.ZoneOffset;
import java.util.List;

public class RoutineHistoryTest {
    private static final long NOW = java.time.Instant.parse("2026-12-24T12:00:00Z").toEpochMilli();

    private static final String RUNS = "{\"ok\":true,\"runs\":["
        + "{\"key\":\"r2\",\"status\":\"failed\",\"manual\":true,\"started\":\"2026-12-24T11:00:00Z\",\"finished\":\"2026-12-24T11:10:00Z\","
        + "\"steps\":[{\"id\":\"scan\",\"status\":\"done\"},{\"id\":\"fix\",\"status\":\"failed\",\"error\":\"boom\"}],"
        + "\"usage\":{\"input\":2100000,\"output\":80000,\"cache\":45000000,\"cost\":1.42}},"
        + "{\"key\":\"r1\",\"status\":\"done\",\"started\":\"2026-12-23T11:00:00Z\",\"finished\":\"2026-12-23T11:04:00Z\",\"result\":\"CI: failed\","
        + "\"steps\":[{\"id\":\"scan\",\"status\":\"done\"}],\"usage\":null}]}";

    @Test
    public void eachPastRunKeepsItsLineUsageResultAndFailure() throws Exception {
        List<RoutineHistory.Run> runs = RoutineHistory.parse(RUNS, NOW, ZoneOffset.UTC);
        assertEquals(2, runs.size());
        RoutineHistory.Run failed = runs.get(0);
        assertTrue(failed.title.startsWith("manual \u00b7 failed at fix"));
        assertEquals("in 2.1M \u00b7 out 80K \u00b7 cache 45M \u00b7 $1.42", failed.usage);
        assertEquals("boom", failed.failure);
        assertTrue(failed.rows.get(1).bad);
        RoutineHistory.Run done = runs.get(1);
        assertEquals("", done.usage);
        assertNull(done.failure);
        assertTrue(done.resultBad);
        assertFalse(done.title.startsWith("manual"));
    }

    @Test
    public void usageLeavesOutACacheAndACostThatAreZero() throws Exception {
        assertEquals("in 900 \u00b7 out 12", RoutineHistory.usageLine(new JSONObject("{\"input\":900,\"output\":12,\"cache\":0,\"cost\":0}")));
        assertEquals("", RoutineHistory.usageLine(null));
    }
}
