package us.ninosh.empi;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import org.json.JSONArray;
import org.junit.Test;

import java.util.List;

public class RoutineAgentsTest {
    private static List<RoutineOptions.Option> options(String value, String choices) throws Exception {
        return RoutineOptions.parse(new JSONArray("[{\"key\":\"agent\",\"label\":\"Agent\",\"choices\":" + choices + ",\"default\":\"omp\",\"value\":\"" + value + "\"}]"));
    }

    @Test
    public void quotaWordsAreToldFromAnOrdinaryFailure() {
        assertTrue(RoutineAgents.quotaHit("API Error: 429 rate_limit_error"));
        assertTrue(RoutineAgents.quotaHit("You have exceeded your quota"));
        assertTrue(RoutineAgents.quotaHit("Your credit balance is too low"));
        assertFalse(RoutineAgents.quotaHit("step build failed: exit 2"));
        assertFalse(RoutineAgents.quotaHit("port 14290 refused"));
        assertFalse(RoutineAgents.quotaHit(null));
    }

    @Test
    public void theOtherAgentsAreTheOnesTheRoutineOffersBesideItsOwn() throws Exception {
        RoutineAgents.Alt alt = RoutineAgents.other(options("omp", "[\"omp\",\"agy\",\"claude\"]"));
        assertEquals("omp", alt.current);
        assertEquals(java.util.Arrays.asList("agy", "claude"), alt.others);
        assertNull(RoutineAgents.other(options("omp", "[\"omp\"]")));
        assertNull(RoutineAgents.other(RoutineOptions.parse(new JSONArray("[{\"key\":\"model\",\"label\":\"Model\",\"choices\":[\"a\",\"b\"],\"default\":\"a\",\"value\":\"a\"}]"))));
    }
}
