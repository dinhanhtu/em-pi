package us.ninosh.empi;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import org.json.JSONException;
import org.junit.Test;

import java.util.Arrays;
import java.util.List;

public class PaneListLogicTest {
    private static PaneInfo pane(String id, String status, String cwd, String extra) throws JSONException {
        return PaneInfo.parse("[{\"paneId\":\"" + id + "\",\"status\":\"" + status + "\",\"agent\":\"omp\",\"cwd\":\"" + cwd + "\"" + extra + "}]").get(0);
    }

    @Test
    public void twoFoldersWithOneNameAreToldApartByTheirParent() throws JSONException {
        List<PaneListGroups.Group> g = PaneListGroups.group(Arrays.asList(pane("%1", "idle", "/a/app", ""), pane("%2", "idle", "/b/app", ""), pane("%3", "idle", "/a/api", "")));
        assertEquals("a/app", g.get(0).title);
        assertEquals("b/app", g.get(1).title);
        assertEquals("api", g.get(2).title);
    }

    @Test
    public void aChipKeepsItsPlaceWhenAPaneChangesState() throws JSONException {
        List<PaneListGroups.Group> now = PaneListGroups.group(Arrays.asList(pane("%1", "attention", "/x/b", ""), pane("%2", "idle", "/x/a", ""), pane("%3", "idle", "/x/c", "")));
        List<PaneListGroups.Group> held = PaneListGroups.holdOrder(Arrays.asList("/x/a", "/x/b"), now);
        assertEquals("/x/a", held.get(0).key);
        assertEquals("/x/b", held.get(1).key);
        assertEquals("/x/c", held.get(2).key);
    }

    @Test
    public void nextSuggestedWrapsAndNeverReturnsTheCurrentProject() throws JSONException {
        List<PaneListGroups.Group> g = PaneListGroups.group(Arrays.asList(pane("%1", "idle", "/x/a", ",\"ghost\":\"run it\""), pane("%2", "idle", "/x/b", ""), pane("%3", "idle", "/x/c", ",\"ghost\":\"ok\",\"busy\":true")));
        assertEquals("/x/a", PaneListGroups.nextSuggested(g, null).key);
        assertEquals("/x/a", PaneListGroups.nextSuggested(g, "/x/b").key);
        assertNull(PaneListGroups.nextSuggested(g, "/x/a"));
    }

    @Test
    public void aSwipeStepsAlongTheChipsWithoutWrappingOrGuessing() {
        List<String> keys = Arrays.asList("a", "b");
        assertEquals(0, PaneListSwipe.stepProject(keys, null, 1));
        assertEquals(PaneListSwipe.STAY, PaneListSwipe.stepProject(keys, null, -1));
        assertEquals(PaneListSwipe.STAY, PaneListSwipe.stepProject(keys, "b", 1));
        assertEquals(-1, PaneListSwipe.stepProject(keys, "a", -1));
        assertEquals(PaneListSwipe.STAY, PaneListSwipe.stepProject(keys, "gone", 1));
    }

    @Test
    public void onlyAQuickSidewaysSwipeAwayFromTheEdgeCounts() {
        assertEquals(1, PaneListSwipe.swipeStep(-120, 10, 300, 200, 400));
        assertEquals(-1, PaneListSwipe.swipeStep(120, 10, 300, 200, 400));
        assertEquals(0, PaneListSwipe.swipeStep(-80, 0, 300, 200, 400));
        assertEquals(0, PaneListSwipe.swipeStep(-120, 100, 300, 200, 400));
        assertEquals(0, PaneListSwipe.swipeStep(-120, 0, 800, 200, 400));
        assertEquals(0, PaneListSwipe.swipeStep(120, 0, 300, 10, 400));
        assertEquals(0, PaneListSwipe.swipeStep(-120, 0, 300, 395, 400));
    }

    @Test
    public void filtersNarrowTheListAndAVanishedProjectFilterIsDropped() throws JSONException {
        PaneListFilter f = new PaneListFilter();
        List<PaneInfo> panes = Arrays.asList(pane("%1", "attention", "/x/a", ""), pane("%2", "idle", "/x/b", ""));
        f.needsOnly = true;
        PaneListFilter.Result r = f.apply(panes, false);
        assertEquals(1, r.visible.size());
        assertEquals(1, r.waiting);
        assertTrue(r.filtered);
        f.clear();
        f.projectFilter = "/x/gone";
        r = f.apply(panes, false);
        assertNull(r.project);
        assertEquals(2, r.visible.size());
        assertFalse(r.filtered);
    }

    @Test
    public void anEmptySearchOfAgentsOffersTheShellPanesThatMatch() throws JSONException {
        PaneListFilter f = new PaneListFilter();
        PaneInfo shell = PaneInfo.parse("[{\"paneId\":\"%9\",\"status\":\"idle\",\"agent\":null,\"cwd\":\"/x/zebra\"}]").get(0);
        f.query = "zebra";
        PaneListFilter.Result r = f.apply(Arrays.asList(pane("%1", "idle", "/x/a", ""), shell), false);
        assertEquals(0, r.visible.size());
        assertEquals(1, r.hiddenShellHits);
        assertEquals("No pane matches \"zebra\".", f.emptyText(r, false));
        assertEquals(1, f.apply(Arrays.asList(shell), true).visible.size());
    }

    @Test
    public void aWordOnlyInTheReplyOrTheScreenGetsAnExcerpt() throws JSONException {
        PaneInfo p = pane("%1", "idle", "/x/a", ",\"lastReplyMd\":\"the migration is done\",\"preview\":\"$ cargo test\\nall green\"");
        assertNull(PaneListHit.find(p, "idle"));
        assertEquals("reply", PaneListHit.find(p, "migration").where);
        assertEquals("screen", PaneListHit.find(p, "green").where);
        assertNotNull(PaneListHit.find(p, "idle migration"));
        assertNull(PaneListHit.find(p, "nothing here"));
    }

    @Test
    public void aSuggestionNeedsAGhostAndAPaneThatIsNotBusy() throws JSONException {
        assertTrue(PaneOrder.hasSuggestion(pane("%1", "idle", "/x", ",\"ghost\":\"go\"")));
        assertFalse(PaneOrder.hasSuggestion(pane("%1", "idle", "/x", ",\"ghost\":\"\"")));
        assertFalse(PaneOrder.hasSuggestion(pane("%1", "idle", "/x", ",\"ghost\":null")));
        assertFalse(PaneOrder.hasSuggestion(pane("%1", "idle", "/x", ",\"ghost\":\"go\",\"busy\":true")));
    }
}
