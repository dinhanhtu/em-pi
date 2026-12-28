package us.ninosh.empi;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Test;

import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.List;

public class RoutineStepsTest {
    private static final ZoneId UTC = ZoneOffset.UTC;
    private static final long NOW = java.time.Instant.parse("2026-12-24T12:00:00Z").toEpochMilli();

    private static String texts(List<RoutineSteps.Row> rows) {
        StringBuilder b = new StringBuilder();
        for (RoutineSteps.Row r : rows) b.append(r.text).append('\n');
        return b.toString();
    }

    @Test
    public void thePlanListsEachStepWithItsFactsAndIndentsALoopBody() throws Exception {
        JSONArray plan = new JSONArray("[{\"id\":\"scan\",\"kind\":\"run\",\"what\":\"list tickets\",\"timeout\":\"5m\",\"retries\":2},"
            + "{\"id\":\"each\",\"kind\":\"each\",\"what\":\"\",\"timeout\":null,\"on_error\":\"continue\","
            + "\"steps\":[{\"id\":\"fix\",\"kind\":\"agent\",\"what\":\"fix it\",\"timeout\":null,\"retries\":1}]}]");
        assertEquals("scan \u00b7 run \u00b7 5m \u00b7 2 retries: list tickets\n"
            + "each \u00b7 each \u00b7 carries on if it fails\n"
            + "\u21b3 fix \u00b7 agent \u00b7 1 retry: fix it\n", texts(RoutineSteps.plan(plan)));
        assertEquals("Plan (1 step)", RoutineSteps.planHeading(1));
        assertEquals("Plan (3 steps)", RoutineSteps.planHeading(3));
    }

    @Test
    public void stepsShowWhatRanRedForTheFailedOneAndTheSkippedNamedTogether() throws Exception {
        JSONArray steps = new JSONArray("[{\"id\":\"a\",\"status\":\"done\",\"items\":3},{\"id\":\"b\",\"status\":\"failed\",\"error\":\"boom\"},"
            + "{\"id\":\"c\",\"status\":\"skipped\"},{\"id\":\"d\",\"status\":\"skipped\"}]");
        List<RoutineSteps.Row> rows = RoutineSteps.steps(steps, "e", UTC);
        assertEquals("e: running now\na: done \u00b7 3 items\nb: failed \u00b7 boom\nskipped: c, d\n", texts(rows));
        assertFalse(rows.get(1).bad);
        assertTrue(rows.get(2).bad);
        assertEquals("2, 2 skipped", RoutineSteps.count(steps));
    }

    @Test
    public void aStepWaitingToTryAgainSaysWhenAndWhetherTheAgentWasRateLimited() throws Exception {
        assertEquals("x: rate limited, tries again at 12:30",
            RoutineSteps.stepLine(new JSONObject("{\"id\":\"x\",\"status\":\"retry\",\"retryAt\":\"2026-12-24T12:30:00Z\",\"error\":\"rate limited: 429\"}"), UTC));
        assertEquals("x: tries again at 13:30 \u00b7 exit 1",
            RoutineSteps.stepLine(new JSONObject("{\"id\":\"x\",\"status\":\"retry\",\"retryAt\":\"2026-12-24T12:30:00Z\",\"error\":\"exit 1\"}"), ZoneOffset.ofHours(1)));
    }

    @Test
    public void aLoopSaysWhichPassItIsOnAndWhenItEnds() throws Exception {
        assertEquals("tasks from tasks.md \u00b7 pass 2 of 3 \u00b7 until 19:00",
            RoutineSteps.loop(new JSONObject("{\"tasks\":null,\"from\":\"tasks.md\",\"max\":3,\"until\":\"2026-12-24T19:00:00Z\",\"pass\":1,\"over\":null}"), UTC));
        assertEquals("1 task \u00b7 pass 1", RoutineSteps.loop(new JSONObject("{\"tasks\":1,\"from\":null,\"max\":null,\"until\":null,\"pass\":0,\"over\":null}"), UTC));
        assertEquals("loop over: 3 passes done", RoutineSteps.loop(new JSONObject("{\"pass\":3,\"over\":\"3 passes done\"}"), UTC));
        assertNull(RoutineSteps.loop(null, UTC));
    }

    @Test
    public void theCardCarriesItsPlanItsStepsAndTheOneRunningNow() throws Exception {
        String json = "{\"listed\":true,\"known\":[{\"name\":\"daily\",\"plan\":[{\"id\":\"scan\",\"kind\":\"run\",\"what\":\"go\",\"timeout\":null}],"
            + "\"loop\":{\"pass\":0,\"max\":2,\"tasks\":null,\"from\":null,\"until\":null,\"over\":null}}],"
            + "\"runs\":[{\"routine\":\"daily\",\"status\":\"running\",\"live\":true,\"started\":\"2026-12-24T11:50:00Z\","
            + "\"current\":{\"step\":\"work\",\"since\":\"2026-12-24T11:55:00Z\"},\"steps\":[{\"id\":\"scan\",\"status\":\"done\"}]}]}";
        RoutineCards.Card c = RoutineCards.parse(json, NOW, UTC).cards.get(0);
        assertEquals("work: running now\nscan: done\n", texts(c.steps));
        assertEquals("1, one running", c.stepsCount);
        assertEquals(1, c.plan.size());
        assertEquals("pass 1 of 2", c.loop);
    }
}
