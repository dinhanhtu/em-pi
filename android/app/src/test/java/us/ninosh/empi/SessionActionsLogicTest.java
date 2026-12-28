package us.ninosh.empi;

import static org.junit.Assert.assertArrayEquals;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;

import org.junit.Test;

import java.util.List;

public class SessionActionsLogicTest {
    @Test
    public void aSessionCanBeHandedToTheOtherAgentsAndNoOneElse() {
        assertArrayEquals(new String[] {"agy"}, SessionActionsLogic.handoverTargets("omp"));
        assertArrayEquals(new String[] {"omp"}, SessionActionsLogic.handoverTargets("agy"));
        assertArrayEquals(new String[] {"omp", "agy"}, SessionActionsLogic.handoverTargets("claude"));
        assertArrayEquals(new String[0], SessionActionsLogic.handoverTargets("alibaba"));
    }

    @Test
    public void theOpenPaneIsFoundByTheSessionIdAndNullWhenItIsInNone() throws Exception {
        String json = "{\"sessions\":[{\"id\":\"s1\",\"paneId\":\"rx:aaaaaa\"},{\"id\":\"s2\",\"paneId\":\"rx:bbbbbb\"}]}";
        assertEquals("rx:bbbbbb", SessionActionsLogic.openPane(json, "s2"));
        assertNull(SessionActionsLogic.openPane(json, "s3"));
        assertNull(SessionActionsLogic.openPane("{}", "s1"));
    }

    @Test
    public void aRunningAgentIsOneOfTheSameAgentInTheSameFolderAndAPlainAgentCountsAsOmp() throws Exception {
        List<PaneInfo> panes = PaneInfo.parse("[{\"paneId\":\"rx:aaaaaa\",\"cwd\":\"/home/t/Develop/em-pi\",\"agent\":\"claude\"},"
                + "{\"paneId\":\"rx:bbbbbb\",\"cwd\":\"/home/t/Develop/other\",\"agent\":\"omp\"},"
                + "{\"paneId\":\"rx:cccccc\",\"cwd\":\"/home/t/Develop/em-pi/\"}]");
        assertEquals("rx:cccccc", SessionActionsLogic.running(panes, "omp", "em-pi").id);
        assertEquals("rx:aaaaaa", SessionActionsLogic.running(panes, "claude", "em-pi").id);
        assertNull(SessionActionsLogic.running(panes, "agy", "em-pi"));
        assertNull(SessionActionsLogic.running(panes, "omp", "elsewhere"));
    }

    @Test
    public void thePressesChangeTheWordsInTheOrderAskThenStart() {
        assertEquals("Resume", SessionActionsLogic.resumeLabel(0));
        assertEquals("Start it?", SessionActionsLogic.resumeLabel(1));
        assertEquals("Starting\u2026", SessionActionsLogic.resumeLabel(2));
        assertEquals("Continue in omp", SessionActionsLogic.handoverLabel("omp", null, false));
        assertEquals("Continue in agy", SessionActionsLogic.handoverLabel("agy", "omp", false));
        assertEquals("Hand over to omp?", SessionActionsLogic.handoverLabel("omp", "omp", false));
        assertEquals("Starting\u2026", SessionActionsLogic.handoverLabel("omp", "omp", true));
    }
}
