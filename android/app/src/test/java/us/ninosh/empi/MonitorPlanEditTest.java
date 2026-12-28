package us.ninosh.empi;

import static org.junit.Assert.assertArrayEquals;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import org.json.JSONObject;
import org.junit.Test;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

public class MonitorPlanEditTest {
    private static MonitorLogic.Pane pane(String id, String status) throws Exception {
        return new MonitorLogic.Pane(new JSONObject("{\"paneId\":\"" + id + "\",\"name\":\"" + id + "\",\"status\":\"" + status + "\"}"));
    }

    private static List<MonitorLogic.Pane> three() throws Exception {
        return Arrays.asList(pane("a", "idle"), pane("b", "working"), pane("c", "attention"));
    }

    @Test
    public void settingsAreReadAndAMissingPaneListMeansEveryPane() throws Exception {
        MonitorPlan.State s = MonitorPlan.parse("{\"settings\":{\"enabled\":true,\"time\":\"08:15\",\"tz\":\"Asia/Singapore\",\"notify\":true,\"model\":null,\"paneIds\":[\"a\",\"b\"]}}");
        assertTrue(s.settings.enabled && s.settings.notify);
        assertEquals("08:15", s.settings.time);
        assertEquals("", s.settings.model);
        assertEquals(Arrays.asList("a", "b"), s.settings.paneIds);
        assertNull(MonitorPlan.parse("{\"settings\":{\"paneIds\":null}}").settings.paneIds);
        assertNull(MonitorPlan.parse("{}").settings.paneIds);
    }

    @Test
    public void untickingOnePaneNarrowsTheScopeAndTickingTheLastOneBackMeansAll() throws Exception {
        List<String> two = MonitorPlanEdit.flip(null, three(), "c");
        assertEquals(Arrays.asList("a", "b"), two);
        assertNull(MonitorPlanEdit.flip(two, three(), "c"));
    }

    @Test
    public void theLastTickedPaneCannotBeUnticked() throws Exception {
        assertTrue(MonitorPlanEdit.flip(Arrays.asList("a"), three(), "a").isEmpty());
    }

    @Test
    public void aSavedScopeWhosePanesAreAllGoneCountsAsEveryPane() throws Exception {
        assertNull(MonitorPlanEdit.live(Arrays.asList("gone"), three()));
        assertEquals(Arrays.asList("gone", "b"), MonitorPlanEdit.live(Arrays.asList("gone", "b"), three()));
        // unticking from a stale scope starts from every pane
        assertEquals(Arrays.asList("b", "c"), MonitorPlanEdit.flip(Arrays.asList("gone"), three(), "a"));
    }

    @Test
    public void scopeBodyIsNullForAllAndAnArrayOtherwise() {
        assertEquals("{\"paneIds\":null}", MonitorPlanEdit.scopeJson(null));
        assertEquals("{\"paneIds\":[\"a\",\"b\"]}", MonitorPlanEdit.scopeJson(Arrays.asList("a", "b")));
    }

    @Test
    public void stagesGoOneAbovePlannedAndStopAtNine() throws Exception {
        MonitorPlan.State s = MonitorPlan.parse("{\"plan\":{\"lines\":[{\"stage\":3},{\"stage\":1}]}}");
        assertEquals(4, MonitorPlanEdit.stages(s.plan.lines));
        MonitorPlan.State top = MonitorPlan.parse("{\"plan\":{\"lines\":[{\"stage\":9}]}}");
        assertEquals(9, MonitorPlanEdit.stages(top.plan.lines));
        assertEquals("1 (first)", MonitorPlanEdit.stageLabel(1));
        assertEquals("2", MonitorPlanEdit.stageLabel(2));
    }

    @Test
    public void aPaneWaitingForThePersonCannotBeGivenATask() throws Exception {
        List<String> ids = new ArrayList<>();
        for (MonitorLogic.Pane p : MonitorPlanEdit.assignable(three())) ids.add(p.id);
        assertEquals(Arrays.asList("a", "b"), ids);
    }

    @Test
    public void lineEditsPostTheIndexAndNullForNoPane() {
        assertEquals("{\"index\":2,\"stage\":3}", MonitorPlanEdit.lineJson(2, "\"stage\":3"));
        assertEquals("{\"index\":0,\"paneId\":null}", MonitorPlanEdit.lineJson(0, MonitorPlanEdit.paneField(null)));
        assertEquals("\"paneId\":\"rx:1\"", MonitorPlanEdit.paneField("rx:1"));
    }

    @Test
    public void settingsBodyTrimsTheModelAndKeepsTheZone() {
        assertEquals("{\"enabled\":true,\"time\":\"07:05\",\"tz\":\"Asia/Singapore\",\"notify\":false,\"model\":\"alibaba/qwen\"}",
            MonitorPlanEdit.settingsJson(true, MonitorPlanEdit.time(7, 5), "Asia/Singapore", false, "  alibaba/qwen "));
        assertArrayEquals(new int[] {8, 15}, MonitorPlanEdit.parseTime("08:15"));
        assertArrayEquals(new int[] {17, 30}, MonitorPlanEdit.parseTime("later"));
    }

    @Test
    public void sendSetsTheModelThenTheAccountThenTypesThePlan() {
        List<String[]> steps = MonitorPlanEdit.sendSteps("rx:1", "alibaba/qwen", "me@x", "Do it");
        assertEquals(3, steps.size());
        assertEquals("/api/panes/rx%3A1/model", steps.get(0)[0]);
        assertEquals("{\"model\":\"alibaba/qwen\"}", steps.get(0)[1]);
        assertEquals("/api/panes/rx%3A1/pin-account", steps.get(1)[0]);
        assertEquals("{\"account\":\"me@x\"}", steps.get(1)[1]);
        assertEquals("/api/panes/rx%3A1/reply", steps.get(2)[0]);
        assertEquals("{\"text\":\"Do it\"}", steps.get(2)[1]);
    }

    @Test
    public void sendWithNoChoicesOnlyTypesThePlanAndTheQuestionNamesWhatWasChosen() {
        assertEquals(1, MonitorPlanEdit.sendSteps("p1", "", "", "x").size());
        assertEquals("Type this day's plan into em-pi?", MonitorPlanEdit.confirm("em-pi", "", ""));
        assertEquals("Type this day's plan into em-pi, on qwen, on account me@x?", MonitorPlanEdit.confirm("em-pi", "qwen", "me@x"));
    }
}
