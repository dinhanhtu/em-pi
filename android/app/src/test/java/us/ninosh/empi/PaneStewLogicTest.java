package us.ninosh.empi;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Test;

import java.io.IOException;
import java.util.Arrays;
import java.util.List;

public class PaneStewLogicTest {
    private static final long NOW = 1_000_000_000L;

    @Test
    public void onlyARunThatEndsIsAnnounced() {
        assertEquals("api needs you.", PaneStewLogic.announce("working", "attention", "api"));
        assertEquals("api finished.", PaneStewLogic.announce("working", "idle", "api"));
        assertNull(PaneStewLogic.announce("working", "working", "api"));
        assertNull(PaneStewLogic.announce("idle", "attention", "api"));
        assertNull(PaneStewLogic.announce(null, "idle", "api"));
    }

    @Test
    public void hintSaysHowLongARunWentOrHowLongItHasBeenQuiet() {
        assertEquals("output is changing", PaneStewLogic.statusHint("working", 0, 0, NOW));
        assertEquals("running 5 min", PaneStewLogic.statusHint("working", NOW, NOW - 300_000, NOW));
        assertEquals("answer below", PaneStewLogic.statusHint("attention", NOW, 0, NOW));
        assertEquals("", PaneStewLogic.statusHint("idle", 0, 0, NOW));
        assertEquals("just went quiet", PaneStewLogic.statusHint("idle", NOW - 59_000, 0, NOW));
        assertEquals("quiet for 1m", PaneStewLogic.statusHint("idle", NOW - 60_000, 0, NOW));
        assertEquals("quiet for 3h", PaneStewLogic.statusHint("idle", NOW - 3 * 3_600_000L, 0, NOW));
    }

    @Test
    public void glanceGitNamesTheBranchThenTheHeadThenDetached() throws Exception {
        assertEquals("main \u00b13 \u21912", gitPart("{\"branch\":\"main\",\"head\":\"abc\",\"changed\":3,\"ahead\":2}"));
        assertEquals("abc", gitPart("{\"branch\":null,\"head\":\"abc\",\"changed\":0,\"ahead\":0}"));
        assertEquals("detached \u00b11", gitPart("{\"branch\":null,\"head\":null,\"changed\":1}"));
    }

    private static String gitPart(String git) throws Exception {
        List<PaneHeadFormat.Part> parts = PaneStewLogic.glanceParts(null, null, null, new JSONObject(git));
        assertEquals(1, parts.size());
        assertEquals(PaneHeadFormat.OK, parts.get(0).tone);
        return parts.get(0).text;
    }

    @Test
    public void glanceListsModelContextCompactionsAndGitInOrderAndSkipsWhatIsMissing() throws Exception {
        JSONObject ctx = new JSONObject("{\"model\":\"claude-opus-4-1\",\"tokens\":50000,\"window\":100000}");
        JSONObject compactions = new JSONObject("{\"lastHour\":3}");
        List<PaneHeadFormat.Part> parts = PaneStewLogic.glanceParts("claude-opus-4-1", ctx, compactions, new JSONObject("{\"branch\":\"main\"}"));
        assertEquals(4, parts.size());
        assertEquals("context 50%", parts.get(1).text);
        assertEquals("compacted 3\u00d7 in 1h", parts.get(2).text);
        assertEquals("main", parts.get(3).text);
        assertTrue(PaneStewLogic.glanceParts(null, null, null, null).isEmpty());
    }

    @Test
    public void plainReportSpeaksSymbolsAsWords() {
        List<PaneHeadFormat.Part> parts = Arrays.asList(
                new PaneHeadFormat.Part("context 25%", PaneHeadFormat.OK),
                new PaneHeadFormat.Part("main \u00b13 \u21912", PaneHeadFormat.OK));
        assertEquals("api is working. context 25 percent. main 3 changed 2 to push.", PaneStewLogic.plainReport("api", "working", parts));
        assertEquals("api needs you.", PaneStewLogic.plainReport("api", "attention", Arrays.asList()));
        assertEquals("api is idle.", PaneStewLogic.plainReport("api", "idle", Arrays.asList()));
    }

    @Test
    public void compactIsOfferedFromHalfFullAndToAgentsThatTakeIt() throws Exception {
        assertTrue(PaneStewLogic.canCompact(new JSONObject("{\"agent\":\"omp\",\"context\":{\"tokens\":50000,\"window\":100000}}")));
        assertFalse(PaneStewLogic.canCompact(new JSONObject("{\"agent\":\"omp\",\"context\":{\"tokens\":49000,\"window\":100000}}")));
        assertTrue(PaneStewLogic.canCompact(new JSONObject("{\"agent\":\"claude\",\"context\":{\"tokens\":200000}}")));
        assertFalse(PaneStewLogic.canCompact(new JSONObject("{\"agent\":\"claude\",\"context\":{\"tokens\":199999}}")));
        assertFalse(PaneStewLogic.canCompact(new JSONObject("{\"agent\":\"codex\",\"context\":{\"tokens\":90000,\"window\":100000}}")));
        assertFalse(PaneStewLogic.canCompact(new JSONObject("{\"agent\":\"omp\"}")));
    }

    @Test
    public void accountRowsShowWhatIsLeftExceptTheMonthlyWindow() throws Exception {
        JSONArray w = new JSONArray("[{\"key\":\"5h\",\"remaining\":96.6},{\"key\":\"month\",\"remaining\":40},{\"key\":\"7d\",\"remaining\":29.4}]");
        assertEquals(" \u00b7 5h 97% \u00b7 7d 29%", PaneStewLogic.pinLeft(w));
        assertEquals("", PaneStewLogic.pinLeft(null));
    }

    @Test
    public void onlyTheServersWaitForAnIdleAgentIsRetried() {
        assertTrue(PaneStewLogic.busy(new NativeApi.Refusal("The agent is working: try again when it is idle.", 409)));
        assertFalse(PaneStewLogic.busy(new NativeApi.Refusal("Server answered 500", 500)));
        assertFalse(PaneStewLogic.busy(new IOException("try again when it is idle")));
    }

    @Test
    public void aRexPaneCanOnlyBeClosed() {
        assertTrue(PaneStewLogic.rexPane("rx:19ed04"));
        assertFalse(PaneStewLogic.rexPane("%91"));
        assertEquals("Close omp? It is stopped.", PaneStewLogic.agentAsk("close", "omp"));
    }
}
