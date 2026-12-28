package us.ninosh.empi;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

public class MonitorLogicTest {
    private static final String BODY = "{\"ok\":true,\"openTasks\":5,\"failedBoards\":[\"voice\"],"
        + "\"panes\":[{\"paneId\":\"a\",\"name\":\"em-pi\",\"folder\":\"em-pi\",\"status\":\"attention\",\"forMs\":300000,\"contextPercent\":62.4,\"changed\":3,\"ahead\":2,\"title\":\"Fix it\"},"
        + "{\"paneId\":\"b\",\"name\":\"pcnode\",\"folder\":\"pcnode\",\"status\":\"working\",\"forMs\":1000,\"contextPercent\":null,\"changed\":0,\"ahead\":0}],"
        + "\"projects\":[{\"project\":\"em-pi\",\"panes\":1,\"waiting\":1,\"working\":0,\"idle\":0,\"tasks\":{\"todo\":2,\"inProgress\":1,\"blocked\":0,\"failed\":1,\"done\":7}},"
        + "{\"project\":\"empty\",\"panes\":0,\"waiting\":0,\"working\":0,\"idle\":0,\"tasks\":null}],"
        + "\"issues\":[{\"kind\":\"waiting\",\"level\":\"high\",\"text\":\"em-pi waits for you\",\"paneId\":\"a\"},{\"kind\":\"x\",\"level\":\"med\",\"text\":\"Board is stale\"}]}";

    @Test
    public void theHeadlineCountsPanesByStateIssuesAndOpenTasks() throws Exception {
        assertEquals("2 panes \u00b7 1 working \u00b7 1 waiting \u00b7 2 to settle \u00b7 5 open tasks", MonitorLogic.head(MonitorLogic.parse(BODY)));
    }

    @Test
    public void anIssueOfNoPaneHasNoPaneIdAndOnlyHighOnesAreHigh() throws Exception {
        MonitorLogic.Day d = MonitorLogic.parse(BODY);
        assertTrue(d.issues.get(0).high);
        assertEquals("a", d.issues.get(0).paneId);
        assertEquals("", d.issues.get(1).paneId);
        assertEquals("voice", d.failedBoards.get(0));
    }

    @Test
    public void aPaneRowSaysWhatItWaitsForAndOmitsWhatItLacks() throws Exception {
        MonitorLogic.Day d = MonitorLogic.parse(BODY);
        assertEquals("waits for you 5m \u00b7 context 62% \u00b7 \u21912 unpushed \u00b7 3 changed", MonitorLogic.paneSub(d.panes.get(0)));
        assertEquals("working 1m", MonitorLogic.paneSub(d.panes.get(1)));
    }

    @Test
    public void aProjectWithoutABoardOrPaneSaysSo() throws Exception {
        MonitorLogic.Day d = MonitorLogic.parse(BODY);
        assertEquals("0 working, 1 waiting, 0 idle", MonitorLogic.projectPanes(d.projects.get(0)));
        assertEquals("1 in progress, 2 to do, 1 failed \u00b7 7 done", MonitorLogic.projectBoard(d.projects.get(0)));
        assertEquals("no pane", MonitorLogic.projectPanes(d.projects.get(1)));
        assertNull(MonitorLogic.projectBoard(d.projects.get(1)));
    }
}
