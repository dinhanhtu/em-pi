package us.ninosh.empi;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.json.JSONObject;
import org.junit.Test;

import java.util.Arrays;
import java.util.List;

public class ConsoleLogicTest {
    private static final String LIST = "{\"ok\":true,\"cwd\":\"/home/u/app\",\"project\":\"app\",\"runs\":["
        + "{\"id\":\"aaaaaaa1\",\"command\":\"ls\",\"started\":1000,\"ended\":4200,\"exit\":0,\"output\":\"a\\nb\\n\",\"label\":\"\",\"pinned\":true,\"shortened\":false},"
        + "{\"id\":\"aaaaaaa2\",\"command\":\"make\",\"started\":5000,\"ended\":null,\"exit\":null,\"output\":\"\\u001b[31mfail\\u001b[0m\",\"label\":\"\",\"pinned\":false,\"shortened\":true}]}";

    @Test
    public void runsComeNewestFirstAndRunningOnesHaveNoEnd() throws Exception {
        ConsoleLogic.Listing l = new ConsoleLogic.Listing(LIST);
        assertEquals("/home/u/app", l.cwd);
        assertEquals("make", l.runs.get(0).command);
        assertTrue(l.runs.get(0).running());
        assertFalse(l.runs.get(1).running());
        assertTrue(l.anyRunning());
        assertTrue(l.runs.get(1).pinned);
        assertEquals("aaaaaaa1", l.find("aaaaaaa1").id);
    }

    @Test
    public void aPanesConsoleHasItsOwnRoutesWithTheIdEscaped() {
        assertEquals("/api/panes/%2512/console", ConsoleLogic.paneBase("%12"));
        assertEquals("/api/panes/rx%3A0c0556/reply", ConsoleLogic.paneReply("rx:0c0556"));
        assertEquals("/api/projects/my%20app/console", ConsoleLogic.base("my app"));
    }

    @Test
    public void askingTheAgentFlattensTheOutputAndKeepsItsEnd() {
        assertEquals("Console command `make all` failed (exit 2). Output: a b Please fix it.", ConsoleLogic.agentAsk("make  all", 2, "a\n\nb \n"));
        assertEquals("Console command `ls` finished. Output: ok Please fix it.", ConsoleLogic.agentAsk("ls", 0, "ok"));
        String long4k = ConsoleLogic.agentAsk("x", 1, "start " + "y".repeat(5000) + " THE END");
        assertEquals(4000, long4k.length());
        assertTrue(long4k.contains("\u2026"));
        assertTrue(long4k.endsWith("THE END Please fix it."));
        assertFalse(long4k.contains("start"));
    }

    @Test
    public void statusNamesTheOutcomeAndHowLong() throws Exception {
        ConsoleLogic.Listing l = new ConsoleLogic.Listing(LIST);
        assertEquals("running 3.0 s", ConsoleLogic.status(l.runs.get(0), 8000));
        assertEquals("done \u00b7 3.2 s", ConsoleLogic.status(l.runs.get(1), 9999));
        JSONObject failed = new JSONObject("{\"id\":\"x\",\"command\":\"c\",\"started\":0,\"ended\":65000,\"exit\":2,\"output\":\"\"}");
        assertEquals("exit 2 \u00b7 1m 05s", ConsoleLogic.status(new ConsoleLogic.Run(failed), 0));
        assertEquals("12 s", ConsoleLogic.took(12_400));
    }

    @Test
    public void steppingStopsAtBothEnds() {
        assertEquals(0, ConsoleLogic.step(-1, 1, 3));
        assertEquals(2, ConsoleLogic.step(2, 1, 3));
        assertEquals(-1, ConsoleLogic.step(0, -1, 3));
        assertEquals(-1, ConsoleLogic.step(-1, -1, 3));
        assertEquals(-1, ConsoleLogic.step(-1, 1, 0));
    }

    @Test
    public void historyDropsRepeats() throws Exception {
        String json = "{\"ok\":true,\"runs\":[{\"id\":\"1\",\"command\":\"a\",\"started\":0,\"ended\":1,\"exit\":0},{\"id\":\"2\",\"command\":\"b\",\"started\":0,\"ended\":1,\"exit\":0},{\"id\":\"3\",\"command\":\"a\",\"started\":0,\"ended\":1,\"exit\":0}]}";
        assertEquals(Arrays.asList("a", "b"), ConsoleLogic.history(new ConsoleLogic.Listing(json).runs));
    }

    @Test
    public void bodiesAndPathsMatchTheServerRoutes() throws Exception {
        assertEquals("/api/projects/my%20app/console", ConsoleLogic.base("my app"));
        assertEquals("ls -l", new JSONObject(ConsoleLogic.commandBody("  ls -l ")).getString("command"));
        assertTrue(new JSONObject(ConsoleLogic.keyBody("interrupt")).getBoolean("interrupt"));
        assertEquals("yes", new JSONObject(ConsoleLogic.lineBody("yes")).getString("line"));
        assertFalse(new JSONObject(ConsoleLogic.pinBody(false)).getBoolean("pinned"));
        assertFalse(ConsoleLogic.canRun("   "));
        assertFalse(ConsoleLogic.canRun(new String(new char[4001]).replace('\0', 'x')));
        assertTrue(ConsoleLogic.canRun("x"));
    }

    @Test
    public void projectsPutTheLastUsedFirst() throws Exception {
        List<String> names = ConsoleLogic.projectNames("{\"projects\":[{\"name\":\"a\"},{\"name\":\"b\"},{\"name\":\"c\"}]}");
        assertEquals(Arrays.asList("c", "a", "b"), ConsoleLogic.order(names, "c"));
        assertEquals(names, ConsoleLogic.order(names, "gone"));
    }

    @Test
    public void copyDropsColourCodes() {
        assertEquals("fail ok", ConsoleLogic.plain("\u001b[31mfail\u001b[0m ok"));
    }

    @Test
    public void aRunKeepsItsNameAndNamingItSendsOneLine() throws Exception {
        String named = "{\"id\":\"aaaaaaa3\",\"command\":\"make\",\"started\":1,\"ended\":2,\"exit\":0,\"output\":\"\",\"label\":\"nightly build\",\"pinned\":false,\"shortened\":false}";
        assertEquals("nightly build", new ConsoleLogic.Run(new JSONObject(named)).label);
        assertEquals("", new ConsoleLogic.Listing(LIST).runs.get(0).label);
        assertEquals("say \"hi\"", new JSONObject(ConsoleLogic.labelBody("say \"hi\"")).getString("label"));
        assertEquals("", new JSONObject(ConsoleLogic.labelBody("")).getString("label"));
        assertEquals(80, ConsoleLogic.MAX_LABEL);
    }

    @Test
    public void sudoAsksForAShellButWordsThatOnlyMentionItDoNot() {
        assertTrue(ConsoleLogic.needsTerminal("sudo -v"));
        assertTrue(ConsoleLogic.needsTerminal("echo 'Asdf' | sudo -S -v && just rebuild"));
        assertTrue(ConsoleLogic.needsTerminal("cd /x; sudo reboot"));
        assertTrue(ConsoleLogic.needsTerminal("FOO=1 sudo make install"));
        assertTrue(ConsoleLogic.needsTerminal("ls\nsudo ls"));
        assertFalse(ConsoleLogic.needsTerminal("echo sudo"));
        assertFalse(ConsoleLogic.needsTerminal("grep sudo /etc/group"));
        assertFalse(ConsoleLogic.needsTerminal("pseudo --help"));
        assertFalse(ConsoleLogic.needsTerminal("just rebuild"));
    }
}
