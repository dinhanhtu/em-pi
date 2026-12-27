package us.ninosh.empi;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import org.json.JSONException;
import org.junit.Test;

import java.util.List;

public class PaneOrderTest {
    private static List<PaneInfo> panes(String... objects) throws JSONException {
        return PaneInfo.parse("[" + String.join(",", objects) + "]");
    }

    private static String pane(String id, String status, long lastChange, String extra) {
        return "{\"paneId\":\"" + id + "\",\"status\":\"" + status + "\",\"lastChange\":" + lastChange + ",\"agent\":\"omp\",\"cwd\":\"/home/me/app\"" + extra + "}";
    }

    private static String ids(List<PaneInfo> list) {
        StringBuilder b = new StringBuilder();
        for (PaneInfo p : list) b.append(p.id).append(' ');
        return b.toString().trim();
    }

    @Test
    public void panesThatWaitComeFirstThenIdleThenBusyNewestFirst() throws JSONException {
        List<PaneInfo> list = panes(pane("%1", "working", 900, ""), pane("%2", "idle", 100, ""), pane("%3", "attention", 50, ""), pane("%4", "idle", 200, ""));
        assertEquals("%3 %4 %2 %1", ids(PaneOrder.sort(list)));
    }

    @Test
    public void pinnedPanesLeadInTheOrderTheyWerePinned() throws JSONException {
        List<PaneInfo> list = panes(pane("%1", "attention", 900, ""), pane("%2", "working", 1, ",\"pinnedAt\":20"), pane("%3", "idle", 5, ",\"pinnedAt\":10"));
        assertEquals("%3 %2 %1", ids(PaneOrder.sort(list)));
    }

    @Test
    public void aPaneWithoutAUsableIdIsDropped() throws JSONException {
        assertEquals("%1", ids(panes(pane("%1", "idle", 1, ""), pane("../x", "idle", 1, ""), "{\"status\":\"idle\"}")));
    }

    @Test
    public void jsonNullsAreNotTheWordNull() throws JSONException {
        PaneInfo p = panes("{\"paneId\":\"%1\",\"status\":\"idle\",\"agent\":null,\"name\":null,\"sessionTitle\":null,\"cwd\":\"/srv/site/\"}").get(0);
        assertNull(p.agent);
        assertNull(p.name);
        assertEquals("site", p.title());
        assertEquals(-1, p.pinnedAt);
    }

    @Test
    public void agentsOnlyHidesPlainShells() throws JSONException {
        List<PaneInfo> list = panes(pane("%1", "idle", 1, ""), "{\"paneId\":\"%2\",\"status\":\"idle\",\"agent\":null}");
        assertEquals("%1", ids(PaneOrder.only(list, false)));
        assertEquals("%1 %2", ids(PaneOrder.only(list, true)));
    }

    @Test
    public void searchNeedsEveryWordSomewhereInThePane() throws JSONException {
        List<PaneInfo> list = panes(pane("%1", "idle", 1, ",\"name\":\"billing\",\"lastPrompt\":\"fix the invoice total\""), pane("%2", "idle", 1, ",\"name\":\"docs\""));
        assertEquals("%1", ids(PaneOrder.search(list, "INVOICE billing")));
        assertEquals("", ids(PaneOrder.search(list, "invoice docs")));
        assertEquals("%1 %2", ids(PaneOrder.search(list, "  ")));
    }

    @Test
    public void aSessionTitleOnlyMatchesAPaneWithoutAName() throws JSONException {
        List<PaneInfo> list = panes(pane("%1", "idle", 1, ",\"name\":\"named\",\"sessionTitle\":\"zebra\""), pane("%2", "idle", 1, ",\"sessionTitle\":\"zebra\""));
        assertEquals("%2", ids(PaneOrder.search(list, "zebra")));
    }

    @Test
    public void searchAlsoReadsTheFullReplyMarkdown() throws JSONException {
        List<PaneInfo> list = panes(pane("%1", "idle", 1, ",\"lastReplyMd\":\"the quokka migration\""), pane("%2", "idle", 1, ""));
        assertEquals("%1", ids(PaneOrder.search(list, "quokka")));
    }

    @Test
    public void onlyAnAgentThatAsksCountsAsWaiting() throws JSONException {
        List<PaneInfo> list = panes(pane("%1", "attention", 1, ""), pane("%2", "idle", 1, ""), "{\"paneId\":\"%3\",\"status\":\"attention\"}");
        assertEquals(1, PaneOrder.waiting(list));
    }

    @Test
    public void theChipNamesWhatTheAgentIsWaitingFor() throws JSONException {
        List<PaneInfo> list = panes(pane("%1", "attention", 1, ""), pane("%2", "idle", 1, ""), pane("%3", "working", 1, ""));
        assertEquals("needs approval", PaneOrder.statusLabel(list.get(0), true));
        assertEquals("waiting", PaneOrder.statusLabel(list.get(0), false));
        assertEquals("idle", PaneOrder.statusLabel(list.get(1), false));
        assertEquals("busy", PaneOrder.statusLabel(list.get(2), false));
    }

    @Test
    public void timeAgoUsesTheLargestWholeUnit() {
        long now = 1_000_000_000L;
        assertEquals("now", PaneOrder.timeAgo(now - 59_000, now));
        assertEquals("1m", PaneOrder.timeAgo(now - 60_000, now));
        assertEquals("59m", PaneOrder.timeAgo(now - 59 * 60_000L, now));
        assertEquals("3h", PaneOrder.timeAgo(now - 3 * 3_600_000L - 1000, now));
        assertEquals("2d", PaneOrder.timeAgo(now - 2 * 86_400_000L, now));
        assertEquals("now", PaneOrder.timeAgo(now + 5000, now));
        assertTrue(PaneOrder.timeAgo(0, now).endsWith("d"));
    }
}
