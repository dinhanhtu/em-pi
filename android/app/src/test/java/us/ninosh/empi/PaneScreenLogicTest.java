package us.ninosh.empi;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;

import org.json.JSONObject;
import org.junit.Test;

public class PaneScreenLogicTest {
    @Test
    public void afterSendNeedsBackOn() {
        assertNull(PaneScreenLogic.afterSend(false, true, "%2"));
        assertEquals(PaneScreenLogic.LIST, PaneScreenLogic.afterSend(true, false, "%2"));
        assertEquals("%2", PaneScreenLogic.afterSend(true, true, "%2"));
        assertEquals(PaneScreenLogic.LIST, PaneScreenLogic.afterSend(true, true, null));
    }

    @Test
    public void closedOnlyForTheTwoFinalAnswers() {
        assertEquals(PaneScreenLogic.CLOSED, PaneScreenLogic.closedText("Pane no longer exists."));
        assertEquals(PaneScreenLogic.BAD_ADDRESS, PaneScreenLogic.closedText("Bad pane id."));
        assertNull(PaneScreenLogic.closedText("The dashboard can't be reached."));
    }

    @Test
    public void titleFallsBackToTheLastFolder() {
        assertEquals("api", PaneScreenLogic.title(null, "/home/a/api/"));
        assertEquals("mine", PaneScreenLogic.title("mine", "/home/a/api"));
    }

    @Test
    public void gitChipPrefersUpstreamThenRemote() throws Exception {
        assertEquals("Git \u00b7 origin/main \u21912 \u21931", PaneScreenLogic.gitChip(new JSONObject("{\"upstream\":\"origin/main\",\"ahead\":2,\"behind\":1}")));
        assertEquals("Git \u00b7 origin", PaneScreenLogic.gitChip(new JSONObject("{\"upstream\":null,\"remote\":{\"name\":\"origin\"}}")));
        assertEquals("Git \u00b7 local", PaneScreenLogic.gitChip(new JSONObject("{}")));
        assertEquals("Git", PaneScreenLogic.gitChip(null));
    }

    @Test
    public void bumpStaysInRange() {
        assertEquals(PaneScreenLogic.MAX_BUMP, PaneScreenLogic.clampBump(99));
        assertEquals(PaneScreenLogic.MIN_BUMP, PaneScreenLogic.clampBump(-9));
    }
}
