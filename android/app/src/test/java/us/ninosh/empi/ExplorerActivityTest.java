package us.ninosh.empi;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;

import org.junit.Test;

import java.util.List;

public class ExplorerActivityTest {
    private static final String LIST = "[{\"paneId\":\"%1\",\"status\":\"idle\"},{\"paneId\":\"%2\",\"status\":\"working\"}]";

    @Test
    public void theStripTakesTheOpenPanesOwnEntry() throws Exception {
        List<PaneInfo> panes = PaneInfo.parse(LIST);
        assertEquals("working", ExplorerActivity.pick(panes, "%2").status);
    }

    @Test
    public void aClosedPaneLeavesNothingToShow() throws Exception {
        assertNull(ExplorerActivity.pick(PaneInfo.parse(LIST), "%9"));
    }
}
