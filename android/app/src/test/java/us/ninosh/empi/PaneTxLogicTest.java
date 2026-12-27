package us.ninosh.empi;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertSame;
import static org.junit.Assert.assertTrue;

import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Test;

import java.io.IOException;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;

public class PaneTxLogicTest {
    private static PaneTxEntry e(String id, String kind, String tool, String... images) {
        return new PaneTxEntry(id, "", kind, tool == null ? "text " + id : tool + ": x", tool, false, Arrays.asList(images), -1, null);
    }

    private static List<String> ids(List<PaneTxEntry> list) {
        List<String> out = new ArrayList<>();
        for (PaneTxEntry x : list) out.add(x.id);
        return out;
    }

    @Test
    public void mergeKeepsTheShownListWhenNothingIsNew() {
        List<PaneTxEntry> shown = Arrays.asList(e("a", "user", null), e("b", "assistant", null));
        assertSame(shown, PaneTxLogic.mergeLatest(shown, Arrays.asList(e("a", "user", null), e("b", "assistant", null))));
    }

    @Test
    public void mergeAppendsOnlyWhatFollowsAnOverlap() {
        List<PaneTxEntry> shown = Arrays.asList(e("a", "user", null), e("b", "assistant", null));
        List<PaneTxEntry> newest = Arrays.asList(e("b", "assistant", null), e("c", "user", null));
        assertEquals(Arrays.asList("a", "b", "c"), ids(PaneTxLogic.mergeLatest(shown, newest)));
    }

    @Test
    public void mergeStartsOverFromTheNewestPageAcrossAGap() {
        List<PaneTxEntry> shown = Arrays.asList(e("a", "user", null), e("b", "assistant", null));
        List<PaneTxEntry> newest = Arrays.asList(e("x", "user", null), e("y", "assistant", null));
        assertEquals(Arrays.asList("x", "y"), ids(PaneTxLogic.mergeLatest(shown, newest)));
        assertEquals(Arrays.asList("x", "y"), ids(PaneTxLogic.mergeLatest(Collections.emptyList(), newest)));
    }

    @Test
    public void toolStepsFoldIntoOneBlockButAPictureStaysOutside() {
        List<PaneTxEntry> list = Arrays.asList(
            e("1", "user", null), e("2", "tool", "bash"), e("3", "result", "bash"), e("4", "result", "shot", "/p.png"),
            e("5", "tool", "read"), e("6", "assistant", null));
        List<PaneTxLogic.Block> blocks = PaneTxLogic.group(list);
        assertEquals(5, blocks.size());
        assertTrue(blocks.get(1).isTools());
        assertEquals(2, blocks.get(1).steps.size());
        assertFalse(blocks.get(2).isTools());
        assertTrue(blocks.get(3).isTools());
        assertEquals("2:3", blocks.get(1).signature());
    }

    @Test
    public void toolSummaryCountsCallsAndNamesFourDistinctTools() {
        List<PaneTxEntry> steps = Arrays.asList(e("1", "tool", "a"), e("2", "tool", "a"), e("3", "tool", "b"), e("4", "result", "b"),
            e("5", "tool", "c"), e("6", "tool", "d"), e("7", "tool", "e"));
        assertEquals("6 tool calls \u00b7 a, b, c, d", PaneTxLogic.toolSummary(steps));
        assertEquals("1 tool call \u00b7 a", PaneTxLogic.toolSummary(Arrays.asList(e("1", "tool", "a"))));
        assertEquals("1 tool call", PaneTxLogic.toolSummary(Arrays.asList(e("1", "result", "a"))));
    }

    @Test
    public void scrollEndsTreatsShortContentAsBothEnds() {
        PaneTxLogic.Ends fits = PaneTxLogic.scrollEnds(0, 500, 800, 48);
        assertTrue(fits.atTop && fits.atBottom);
        PaneTxLogic.Ends middle = PaneTxLogic.scrollEnds(1000, 3000, 800, 48);
        assertFalse(middle.atTop || middle.atBottom);
        assertTrue(PaneTxLogic.scrollEnds(2200, 3000, 800, 48).atBottom);
        assertFalse(PaneTxLogic.scrollEnds(2151, 3000, 800, 48).atBottom);
        assertTrue(PaneTxLogic.scrollEnds(47, 3000, 800, 48).atTop);
        assertFalse(PaneTxLogic.scrollEnds(48, 3000, 800, 48).atTop);
    }

    @Test
    public void olderLoadsOnlyForAReaderScrolledUpWithNothingInTheWay() {
        PaneTxLogic.Ends top = new PaneTxLogic.Ends(true, false);
        assertEquals(Long.valueOf(7), PaneTxLogic.olderOnTop(top, 7L, false, false));
        assertNull(PaneTxLogic.olderOnTop(top, null, false, false));
        assertNull(PaneTxLogic.olderOnTop(top, 7L, true, false));
        assertNull(PaneTxLogic.olderOnTop(top, 7L, false, true));
        assertNull(PaneTxLogic.olderOnTop(new PaneTxLogic.Ends(true, true), 7L, false, false));
        assertNull(PaneTxLogic.olderOnTop(new PaneTxLogic.Ends(false, false), 7L, false, false));
    }

    @Test
    public void aFirstLookReadsBackUntilSixMessagesOrFivePages() {
        List<PaneTxEntry> tools = Arrays.asList(e("1", "tool", "a"), e("2", "user", null));
        assertTrue(PaneTxLogic.wantsOlder(tools, 5L, false, 0));
        assertFalse(PaneTxLogic.wantsOlder(tools, null, false, 0));
        assertFalse(PaneTxLogic.wantsOlder(tools, 5L, true, 0));
        assertFalse(PaneTxLogic.wantsOlder(tools, 5L, false, 5));
        List<PaneTxEntry> six = new ArrayList<>();
        for (int i = 0; i < 6; i++) six.add(e("m" + i, i % 2 == 0 ? "user" : "assistant", null));
        assertFalse(PaneTxLogic.wantsOlder(six, 5L, false, 0));
    }

    @Test
    public void recentImagesAreTheNewestEightWithoutRepeatsOldestFirst() {
        List<PaneTxEntry> list = new ArrayList<>();
        for (int i = 0; i < 6; i++) list.add(e("i" + i, "user", null, "/a" + i, "/a" + (i + 1)));
        List<String> out = PaneTxLogic.recentImages(list, 8);
        assertEquals(Arrays.asList("/a0", "/a1", "/a2", "/a3", "/a4", "/a5", "/a6"), out);
        assertEquals(Arrays.asList("/a5", "/a6"), PaneTxLogic.recentImages(list, 2));
    }

    @Test
    public void onlyANotFoundMeansTheSessionIsGone() {
        assertTrue(PaneTxLogic.sessionGone(new NativeApi.Refusal("no", 404)));
        assertFalse(PaneTxLogic.sessionGone(new NativeApi.Refusal("no", 502)));
        assertFalse(PaneTxLogic.sessionGone(new IOException("offline")));
    }

    @Test
    public void typedAddressesBecomeLinksWithoutTheirClosingPunctuation() {
        List<PaneReplyInline.Run> runs = PaneTxLogic.urlRuns("see https://a.b/c?d=1. then **x**");
        assertEquals(3, runs.size());
        assertEquals("https://a.b/c?d=1", runs.get(1).url);
        assertEquals(". then **x**", runs.get(2).text);
    }

    @Test
    public void subAgentsShowNewestFirstAndKeepAnOldParentOfARecentOne() throws Exception {
        long now = 10L * 24 * 3600 * 1000;
        long day = 24L * 3600 * 1000;
        JSONArray rows = new JSONArray("[{\"id\":\"old\",\"title\":\"old\",\"updated\":" + (now - 9 * day) + ",\"children\":[{\"id\":\"kid\",\"title\":\"kid\",\"updated\":" + (now - day) + "}]},"
            + "{\"id\":\"gone\",\"title\":\"gone\",\"updated\":" + (now - 8 * day) + "},{\"id\":\"new\",\"title\":\"new\",\"updated\":" + (now - 60000) + "}]");
        List<PaneTxSubs.Row> recent = PaneTxSubs.rows(rows, false, now);
        assertEquals(3, recent.size());
        assertEquals("new", recent.get(0).title);
        assertEquals("old", recent.get(1).title);
        assertEquals(1, recent.get(2).depth);
        assertEquals(4, PaneTxSubs.rows(rows, true, now).size());
    }

    @Test
    public void usageLineNamesWhatIsKnownAndMarksEstimates() throws Exception {
        assertEquals("sonnet-4-6 \u00b7 in 2K \u00b7 out 900 \u00b7 ~$1.50+",
            PaneTxSubs.usageLine(new JSONObject("{\"model\":\"anthropic/claude-sonnet-4-6\",\"input\":2000,\"output\":900,\"cost\":1.5,\"costEst\":true,\"costPartial\":true}")));
        assertEquals("", PaneTxSubs.usageLine(new JSONObject("{\"model\":null,\"cost\":null}")));
        assertEquals("own 4.1M + sub-agents 54.8M", PaneTxSubs.splitLabel(new JSONObject("{\"own\":4100000,\"subagents\":54800000}")));
        assertEquals("", PaneTxSubs.splitLabel(new JSONObject("{\"own\":4100000}")));
    }

    @Test
    public void searchedPercentCountsFromTheEndOfTheFile() {
        assertEquals(Integer.valueOf(100), PaneTxLogic.searchedPercent(null, 500));
        assertEquals(Integer.valueOf(75), PaneTxLogic.searchedPercent(250L, 1000));
        assertNull(PaneTxLogic.searchedPercent(900L, 0));
        assertNull(PaneTxLogic.searchedPercent(1200L, 1000));
    }
}
