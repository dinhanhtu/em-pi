package us.ninosh.empi;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

import java.util.List;

public class MonitorPlanTest {
    private static final String BODY = "{\"ok\":true,\"settings\":{},\"status\":{\"state\":\"idle\"},\"auto\":{\"state\":\"running\",\"stage\":2,\"message\":\"\"},"
        + "\"plan\":{\"for\":\"2026-12-11\",\"madeAt\":1000,\"summary\":\"A light day.\",\"model\":\"qwen3\",\"lines\":["
        + "{\"task\":\"Docs\",\"taskId\":null,\"project\":\"em-pi\",\"minutes\":30,\"paneId\":null,\"pane\":null,\"why\":\"no pane\"},"
        + "{\"task\":\"API\",\"taskId\":\"em-pi-T1\",\"project\":\"em-pi\",\"minutes\":90,\"paneId\":\"p1\",\"pane\":\"em-pi\",\"stage\":2,\"why\":\"after the schema\"},"
        + "{\"task\":\"Schema\",\"taskId\":\"em-pi-T0\",\"project\":\"em-pi\",\"minutes\":45,\"paneId\":\"p1\",\"pane\":\"em-pi\",\"stage\":1,\"why\":\"first\"},"
        + "{\"task\":\"Lint\",\"project\":\"pcnode\",\"minutes\":20,\"paneId\":\"p2\",\"pane\":\"pcnode\",\"why\":\"quick\",\"skip\":true}]}}";

    private static MonitorPlan.Plan plan() throws Exception {
        return MonitorPlan.parse(BODY).plan;
    }

    @Test
    public void aLineWithoutAStageIsStageOneAndSkippedMinutesDoNotCount() throws Exception {
        MonitorPlan.Plan p = plan();
        assertEquals(1, p.lines.get(0).stage);
        assertEquals(30 + 90 + 45, p.minutes());
        assertTrue(p.lines.get(3).skip);
    }

    @Test
    public void panesComeBusiestFirstAndTheLinesNoPaneTookComeLast() throws Exception {
        List<MonitorPlan.Work> w = MonitorPlan.byPane(plan().lines);
        assertEquals("em-pi", w.get(0).pane);
        assertEquals(135, w.get(0).minutes);
        assertEquals("pcnode", w.get(1).pane);
        assertEquals(0, w.get(1).minutes);
        assertEquals("No pane yet", w.get(2).pane);
    }

    @Test
    public void withinAPaneTheEarlierStageComesFirstAndItsLineIndexStaysTheServers() throws Exception {
        MonitorPlan.Work w = MonitorPlan.byPane(plan().lines).get(0);
        assertEquals("Schema", w.lines.get(0).task);
        assertEquals(2, w.lines.get(0).index);
        assertEquals("API", w.lines.get(1).task);
    }

    @Test
    public void theRunOrderCountsOnlyUnskippedTasksPerStage() throws Exception {
        List<String> runs = MonitorPlanText.stageRuns(plan().lines);
        assertEquals(2, runs.size());
        assertEquals("First 2 tasks \u00b7 1 h 15 min", runs.get(0));
        assertEquals("Stage 2 1 task \u00b7 1 h 30 min", runs.get(1));
    }

    @Test
    public void sendNamesTheBoardIdsAndOnlyAStagedPlanGetsTheStageRule() throws Exception {
        MonitorPlan.Work w = MonitorPlan.byPane(plan().lines).get(0);
        assertEquals("Plan for Fri 11 Dec, in this order:\n1. [stage 1] Schema (task em-pi-T0), about 45 min\n2. [stage 2] API (task em-pi-T1), about 1 h 30 min"
            + "\nStart with the lowest stage. Begin a later stage only when I say the earlier ones are done.", MonitorPlanText.sendText(w, "Fri 11 Dec"));
        MonitorPlan.Work none = MonitorPlan.byPane(plan().lines).get(2);
        assertEquals("Plan for Fri 11 Dec, in this order:\n1. Docs, about 30 min", MonitorPlanText.sendText(none, "Fri 11 Dec"));
    }

    @Test
    public void aWorkWhoseEveryTaskIsSkippedCannotBeSent() throws Exception {
        assertTrue(MonitorPlan.byPane(plan().lines).get(1).allSkipped());
        assertFalse(MonitorPlan.byPane(plan().lines).get(0).allSkipped());
    }

    @Test
    public void hoursReadAsTheWebDoes() {
        assertEquals("59 min", MonitorPlanText.hours(59));
        assertEquals("2 h", MonitorPlanText.hours(120));
        assertEquals("1 h 5 min", MonitorPlanText.hours(65));
    }

    @Test
    public void theDayIsReadAsALocalDateAndAnythingElseStaysAsItIs() {
        assertEquals("not a day", MonitorPlanText.dayLabel("not a day"));
        assertTrue(MonitorPlanText.dayLabel("2026-12-11").contains("11"));
    }

    @Test
    public void anAutoRunThatPlansOrRunsIsBusyAndNoPlanIsNull() throws Exception {
        MonitorPlan.State s = MonitorPlan.parse(BODY);
        assertTrue(s.autoOn());
        assertTrue(s.busy());
        assertEquals("Auto run: stage 2 is going.", MonitorPlanView.autoLine(s));
        MonitorPlan.State idle = MonitorPlan.parse("{\"ok\":true,\"plan\":null,\"status\":{\"state\":\"failed\",\"error\":\"model refused\"},\"auto\":{\"state\":\"off\"}}");
        assertEquals(null, idle.plan);
        assertEquals("model refused", idle.failure);
        assertFalse(idle.busy());
        assertEquals("", MonitorPlanView.autoLine(idle));
    }

    @Test
    public void theSummaryLineSaysWhoMadeIt() throws Exception {
        assertEquals("4 tasks, 2 h 45 min, made just now by qwen3", MonitorPlanText.summary(plan(), 1000));
    }
}
