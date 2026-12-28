package us.ninosh.empi;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

public class GateGitFoldTest {
    private static final String BODY = "{\"ok\":true,\"git\":{\"branch\":\"main\",\"head\":\"abc\",\"changed\":5,\"ahead\":2,\"behind\":0,"
            + "\"files\":[{\"path\":\"a.ts\",\"letter\":\"M\"},{\"path\":\"new.ts\",\"letter\":\"?\"}],\"remote\":null}}";

    @Test
    public void readsTheLabelTheFilesAndHowManyWereLeftOut() throws Exception {
        GateGitFold.Git g = GateGitFold.parse(BODY);
        assertEquals("main \u00b7 5 changed \u00b7 \u21912", g.label);
        assertEquals(2, g.files.size());
        assertEquals("?", g.files.get(1).letter);
        assertEquals(3, g.more);
    }

    @Test
    public void aFolderThatIsNoRepositoryHasNothingToShow() throws Exception {
        assertNull(GateGitFold.parse("{\"ok\":true,\"git\":null}"));
    }

    @Test
    public void aRefreshThatChangedNothingKeepsTheSameSignatureAndAChangeDoesNot() throws Exception {
        String same = GateGitFold.parse(BODY).signature();
        assertEquals(same, GateGitFold.parse(BODY).signature());
        assertTrue(!same.equals(GateGitFold.parse(BODY.replace("\"M\"", "\"A\"")).signature()));
    }

    @Test
    public void lettersAreNamedAndAnUnknownOneStaysAsItIs() {
        assertEquals("untracked", GateGitFold.statusWord("?"));
        assertEquals("conflict", GateGitFold.statusWord("U"));
        assertEquals("X", GateGitFold.statusWord("X"));
    }

    @Test
    public void fileHeadersOfADiffAreNotAddedOrRemovedLines() {
        assertTrue(DiffText.header("+++ b/a.ts"));
        assertTrue(DiffText.header("--- a/a.ts"));
        assertTrue(!DiffText.header("+const x = 1;"));
    }
}
