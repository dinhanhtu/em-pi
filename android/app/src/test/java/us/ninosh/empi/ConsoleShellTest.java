package us.ninosh.empi;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;

import org.junit.Test;

public class ConsoleShellTest {
    private static ConsoleLogic.Listing listing(String fields) throws Exception {
        return new ConsoleLogic.Listing("{" + fields + ",\"runs\":[]}");
    }

    @Test
    public void theServersProjectNameWins() throws Exception {
        assertEquals("app", ConsoleShell.projectOf(listing("\"cwd\":\"/home/u/other/app\",\"project\":\"app\"")));
    }

    @Test
    public void aFolderOutsideTheProjectsRootIsNamedByItsLastPart() throws Exception {
        assertEquals("work", ConsoleShell.projectOf(listing("\"cwd\":\"/srv/work/\",\"project\":null")));
        assertEquals("work", ConsoleShell.projectOf(listing("\"cwd\":\"/srv/work\"")));
    }

    @Test
    public void noFolderYetMeansNoShell() throws Exception {
        assertNull(ConsoleShell.projectOf(null));
        assertNull(ConsoleShell.projectOf(listing("\"project\":null")));
    }

    @Test
    public void theRequestNamesTheProjectAndEscapesThePaneId() throws Exception {
        assertEquals("{\"name\":\"my \\\"app\\\"\"}", ConsoleShell.openBody("my \"app\""));
        assertEquals("/api/panes/%253/screen?lines=1", ConsoleShell.probe("%3"));
        assertEquals("/api/panes/%253/termkey", ConsoleShell.typing("%3"));
    }
}
