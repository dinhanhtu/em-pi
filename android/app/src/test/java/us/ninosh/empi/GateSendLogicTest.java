package us.ninosh.empi;

import static org.junit.Assert.assertEquals;

import org.junit.Test;

import java.util.List;

public class GateSendLogicTest {
    private static GateInfo gate(String title, String body, String routine) throws Exception {
        String json = "{\"gates\":[{\"id\":\"g1\",\"routine\":\"" + routine + "\",\"title\":\"" + title + "\",\"body\":\"" + body
            + "\",\"options\":[],\"status\":\"open\",\"created\":\"2026-01-01T00:00:00Z\"}]}";
        return GateInfo.parse(json).get(0);
    }

    private static String pane(String id, String name, String cwd, String agent) {
        return "{\"paneId\":\"" + id + "\",\"name\":\"" + name + "\",\"cwd\":\"" + cwd + "\",\"agent\":" + (agent == null ? "null" : "\"" + agent + "\"") + ",\"status\":\"idle\",\"lastChange\":1}";
    }

    private static List<PaneInfo> panes(String... json) throws Exception {
        return PaneInfo.parse("[" + String.join(",", json) + "]");
    }

    @Test
    public void shellsAreLeftOutAndTheOnesNamedInTheQuestionComeFirst() throws Exception {
        List<PaneInfo> r = GateSendLogic.rank(panes(
            pane("%1", "alpha", "/code/alpha", "omp"),
            pane("%2", "", "/code/shop", "claude"),
            pane("%3", "shell", "/code/shop", null)),
            gate("Deploy shop?", "", "nightly"));
        assertEquals(2, r.size());
        assertEquals("%2", r.get(0).id);
        assertEquals("%1", r.get(1).id);
    }

    @Test
    public void shortWordsInAPathDoNotCountAndTiesSortByTitle() throws Exception {
        List<PaneInfo> r = GateSendLogic.rank(panes(
            pane("%1", "zed", "/a/b", "omp"),
            pane("%2", "Mid", "/a/b", "omp"),
            pane("%3", "app", "/a/b", "omp")),
            gate("an a b question", "", "r"));
        assertEquals("%3", r.get(0).id);
        assertEquals("%2", r.get(1).id);
        assertEquals("%1", r.get(2).id);
    }

    @Test
    public void theTextIsTitleThenBodyCutAtTheLimit() throws Exception {
        assertEquals("Commit?", GateSendLogic.text(gate("Commit?", "", "r")));
        assertEquals("Commit?\n\n3 files", GateSendLogic.text(gate("Commit?", "3 files", "r")));
        String long4 = "x".repeat(5000);
        assertEquals(GateSendLogic.MAX, GateSendLogic.text(gate("T", long4, "r")).length());
    }
}
