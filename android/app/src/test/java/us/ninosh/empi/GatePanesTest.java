package us.ninosh.empi;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

import java.util.List;

public class GatePanesTest {
    private static String pane(String id, String cwd, String status, String extra) throws Exception {
        return "{\"paneId\":\"" + id + "\",\"cwd\":\"" + cwd + "\",\"agent\":\"omp\",\"status\":\"" + status + "\",\"lastChange\":1" + extra + "}";
    }

    private static final String RAN = ",\"activity\":[{\"s\":\"working\"}]";

    private static GatePanes.Live live(String folder, String... panes) throws Exception {
        return GatePanes.live(PaneInfo.parse("[" + String.join(",", panes) + "]"), folder);
    }

    @Test
    public void onlyAgentsInsideTheFolderWithSomethingToShowCount() throws Exception {
        GatePanes.Live l = live("/code/shop/",
            pane("%1", "/code/shop", "working", RAN),
            pane("%2", "/code/shop/api", "idle", RAN),
            pane("%3", "/code/shopping", "idle", RAN),
            pane("%4", "/code/shop", "idle", ",\"activity\":[{\"s\":\"idle\"}]"),
            pane("%5", "/code/shop", "idle", ",\"jobs\":[{\"kind\":\"build\"}]"));
        assertEquals(3, l.shown.size() + l.more);
        assertTrue(l.shown.get(0).id.equals("%2") || l.shown.get(0).id.equals("%5"));
    }

    @Test
    public void twoAreShownTheRestCountedNeedsYouFirst() throws Exception {
        GatePanes.Live l = live("/code/shop", pane("%1", "/code/shop", "working", RAN), pane("%2", "/code/shop", "idle", RAN), pane("%3", "/code/shop", "attention", RAN));
        assertEquals("%3", l.shown.get(0).id);
        assertEquals(2, l.shown.size());
        assertEquals(1, l.more);
    }

    @Test
    public void aProjectIsFoundByTheNameOfItsFolderNotByAPartOfIt() throws Exception {
        List<PaneInfo> panes = PaneInfo.parse("[" + String.join(",",
            pane("%1", "/code/shop", "working", RAN),
            pane("%2", "/home/me/shop/", "idle", RAN),
            pane("%3", "/code/shop/api", "idle", RAN),
            pane("%4", "/code/shopping", "idle", RAN),
            pane("%5", "/code/shop", "idle", ",\"activity\":[{\"s\":\"idle\"}]")) + "]");
        GatePanes.Live l = GatePanes.inProject(panes, "shop");
        assertEquals(2, l.shown.size() + l.more);
        assertEquals("%3", GatePanes.inProject(panes, "api").shown.get(0).id);
        assertEquals(0, GatePanes.inProject(panes, "none").shown.size());
    }

    @Test
    public void theDigestChangesWhenAStripAppearsOrGoes() throws Exception {
        String quiet = GatePanes.digest(PaneInfo.parse("[" + pane("%1", "/code/shop", "idle", ",\"activity\":[{\"s\":\"idle\"}]") + "]"));
        String busy = GatePanes.digest(PaneInfo.parse("[" + pane("%1", "/code/shop", "working", RAN) + "]"));
        assertEquals("", quiet);
        assertTrue(busy.contains("%1"));
    }

    @Test
    public void homeAndNoFolderMatchNone() throws Exception {
        assertEquals(0, live("~", pane("%1", "/code/shop", "working", RAN)).shown.size());
        assertEquals(0, live(null, pane("%1", "/code/shop", "working", RAN)).shown.size());
    }
}
