package us.ninosh.empi;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNotEquals;
import static org.junit.Assert.assertNull;

import org.json.JSONObject;
import org.junit.Test;

import java.util.ArrayList;
import java.util.List;

public class TasksLogicTest {
    private static TasksLogic.Task task(String id, String feature, String desc, String status, String project) {
        return new TasksLogic.Task(id, feature, desc, status, project);
    }

    private static String ids(List<TasksLogic.Task> tasks) {
        StringBuilder b = new StringBuilder();
        for (TasksLogic.Task t : tasks) b.append(t.id).append(' ');
        return b.toString().trim();
    }

    @Test
    public void listingReadsTheServersAnswerAndLeavesTheProjectOffSingleProjectTasks() throws Exception {
        TasksLogic.Listing l = new TasksLogic.Listing("{\"ok\":true,\"project\":\"em\",\"projects\":[\"em\",\"koufu\"],"
            + "\"tasks\":[{\"task_id\":\"a-T1\",\"feature_slug\":\"a\",\"description\":\"do it\",\"status\":\"todo\"}],\"failed\":[\"x\"]}");
        assertEquals("em", l.project);
        assertEquals(2, l.projects.size());
        assertEquals("x", l.failed.get(0));
        assertNull(l.tasks.get(0).project);
        assertEquals("do it", l.tasks.get(0).description);
    }

    @Test
    public void filterNeedsEveryWordInAnyCaseAndOrderAcrossProjectFeatureIdDescriptionAndStatus() {
        List<TasksLogic.Task> all = new ArrayList<>();
        all.add(task("f-T1", "login", "Fix the Session cookie", "todo", "koufu"));
        all.add(task("f-T2", "login", "Add logout", "done", "koufu"));
        all.add(task("g-T3", "billing", "Cookie banner", "todo", "em"));
        assertEquals("f-T1 g-T3", ids(TasksLogic.filter(all, "COOKIE")));
        assertEquals("f-T1", ids(TasksLogic.filter(all, "cookie koufu")));
        assertEquals("f-T2", ids(TasksLogic.filter(all, "done login")));
        assertEquals("f-T1 f-T2 g-T3", ids(TasksLogic.filter(all, "  ")));
    }

    @Test
    public void groupKeepsTheOrderProjectsAndFeaturesAreFirstMet() {
        List<TasksLogic.Task> all = new ArrayList<>();
        all.add(task("1", "b", "", "todo", "p2"));
        all.add(task("2", "a", "", "todo", "p1"));
        all.add(task("3", "b", "", "todo", "p2"));
        all.add(task("4", "c", "", "todo", null));
        assertEquals("[p2, p1, ]", TasksLogic.group(all).keySet().toString());
        assertEquals(2, TasksLogic.group(all).get("p2").get("b").size());
    }

    @Test
    public void shutFilterNamesTheProjectOnlyWhenThereIsAChoice() {
        assertEquals("todo", TasksLogic.filterLabel("todo", "em", 1));
        assertEquals("done \u00b7 em", TasksLogic.filterLabel("done", "em", 2));
        assertEquals("all \u00b7 All projects", TasksLogic.filterLabel("all", "all", 3));
    }

    @Test
    public void promptCollapsesTheDescriptionsWhitespace() {
        assertEquals("Work on the em task a-T1: one two three", TasksLogic.prompt(task("a-T1", "a", "one\n  two\tthree ", "todo", null), "em"));
    }

    @Test
    public void targetsAreAgentsOnlyOwnProjectFirstThenIdleWorkingAttention() throws Exception {
        String json = "[" + pane("%1", "/x/other", "claude", "idle") + "," + pane("%2", "/x/em", "omp", "attention") + "," + pane("%3", "/x/em", null, "idle") + ","
            + pane("%4", "/x/em", "omp", "idle") + "," + pane("%5", "/x/other", "omp", "working") + "]";
        List<PaneInfo> out = TasksLogic.targets(PaneInfo.parse(json), "em");
        StringBuilder b = new StringBuilder();
        for (PaneInfo p : out) b.append(p.id).append(' ');
        assertEquals("%4 %2 %1 %5", b.toString().trim());
    }

    private static String pane(String id, String cwd, String agent, String status) {
        return "{\"paneId\":\"" + id + "\",\"target\":\"t\",\"cwd\":\"" + cwd + "\",\"agent\":" + (agent == null ? "null" : "\"" + agent + "\"") + ",\"status\":\"" + status + "\"}";
    }

    @Test
    public void paneKeyChangesWhenAnAgentsToolOrJobsChangeSoTheActivityStripIsRedrawn() throws Exception {
        TaskPanel.State s = new TaskPanel.State();
        s.panes = PaneInfo.parse("[{\"paneId\":\"%1\",\"agent\":\"omp\",\"status\":\"working\",\"tool\":{\"name\":\"bash\",\"text\":\"ls\"}}]");
        String before = s.paneKey();
        s.panes = PaneInfo.parse("[{\"paneId\":\"%1\",\"agent\":\"omp\",\"status\":\"working\",\"tool\":{\"name\":\"read\",\"text\":\"a.ts\"}}]");
        assertNotEquals(before, s.paneKey());
        String same = s.paneKey();
        s.panes = PaneInfo.parse("[{\"paneId\":\"%1\",\"agent\":\"omp\",\"status\":\"working\",\"tool\":{\"name\":\"read\",\"text\":\"a.ts\"}}]");
        assertEquals(same, s.paneKey());
    }

    @Test
    public void factsLeaveOutWhatTheBoardHasNoValueForAndFormatTheRest() throws Exception {
        JSONObject d = new JSONObject("{\"phase\":\"implement\",\"file_path\":\"`src/a.ts`\",\"time_spent_mins\":75.2,\"human_time_mins\":30,"
            + "\"total_tokens\":12500,\"tokens_estimated\":true,\"implementer\":null,\"updated_at\":\"2026-12-24T10:15:30.000Z\"}");
        StringBuilder b = new StringBuilder();
        for (String[] f : TasksLogic.facts(d)) b.append(f[0]).append('=').append(f[1]).append(';');
        assertEquals("Phase=implement;File=src/a.ts;Spent=1h 15m (30m by hand);Tokens=12.5K (estimate);Updated=2026-12-24 10:15;", b.toString());
        assertEquals("Spent=20m by hand;", TasksLogic.facts(new JSONObject("{\"human_time_mins\":20}")).stream().map(f -> f[0] + "=" + f[1] + ";").reduce("", String::concat));
    }
}
