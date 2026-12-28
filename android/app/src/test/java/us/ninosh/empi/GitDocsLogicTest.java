package us.ninosh.empi;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

import java.util.Arrays;
import java.util.List;

public class GitDocsLogicTest {
    @Test
    public void aTabFromAnOlderBuildOrNothingFallsBackToChanges() {
        assertEquals("docs", GitDocsLogic.tab("docs"));
        assertEquals("history", GitDocsLogic.tab("history"));
        assertEquals("changes", GitDocsLogic.tab("branches"));
        assertEquals("changes", GitDocsLogic.tab(""));
    }

    @Test
    public void theListKeepsMarkdownInServerOrderAndCountsDiagramPagesApart() throws Exception {
        GitDocsLogic.Listing l = new GitDocsLogic.Listing("{\"docs\":[\"README.md\",\"AGENTS.markdown\",\"docs/arch.HTML\",\"docs/plan.md\",\"out/flow.html\"]}");
        assertEquals(Arrays.asList("README.md", "AGENTS.markdown", "docs/plan.md"), l.files);
        assertEquals(2, l.pages);
    }

    @Test
    public void aDocKeepsItsTextAndWhetherItWasCut() throws Exception {
        GitDocsLogic.Doc d = new GitDocsLogic.Doc("{\"text\":\"# Hi\\n\",\"truncated\":true}");
        assertEquals("# Hi\n", d.text);
        assertTrue(d.truncated);
        assertFalse(new GitDocsLogic.Doc("{\"text\":\"x\"}").truncated);
    }

    @Test
    public void filterNeedsEveryWordInAnyOrderAndAnyCase() {
        List<String> paths = Arrays.asList("README.md", "docs/input/native-git.md", "mobile/README.md");
        assertEquals(3, GitDocsLogic.filter(paths, "   ").size());
        assertEquals(Arrays.asList("README.md", "mobile/README.md"), GitDocsLogic.filter(paths, "readme"));
        assertEquals(Arrays.asList("docs/input/native-git.md"), GitDocsLogic.filter(paths, "GIT input"));
        assertEquals(0, GitDocsLogic.filter(paths, "readme input").size());
    }

    @Test
    public void thePathIsEncodedSoASpaceOrHashStaysInTheQuery() {
        assertEquals("/api/panes/p/git/doc?path=docs%2Fmy%20plan%23.md", GitDocsLogic.doc("/api/panes/p/git", "docs/my plan#.md"));
    }

    @Test
    public void theNoteSaysHowManyPagesStayOnTheDashboard() {
        assertNull(GitDocsLogic.pagesNote(0));
        assertEquals("1 diagram page stays on the dashboard.", GitDocsLogic.pagesNote(1));
        assertEquals("3 diagram pages stay on the dashboard.", GitDocsLogic.pagesNote(3));
    }

    @Test
    public void aHeadingReadsWithoutItsMarkdownMarks() {
        assertEquals("Setup with git status", GitDocsLogic.headingText("Setup with `git status`"));
        assertEquals("Why it matters", GitDocsLogic.headingText("**Why** it [matters](http://x.test/a) "));
    }

    @Test
    public void aFindBoxIsOfferedOnlyForALongFile() {
        assertFalse(GitDocsLogic.findable(""));
        assertFalse(GitDocsLogic.findable("x".repeat(GitDocsLogic.FIND_FROM - 1)));
        assertTrue(GitDocsLogic.findable("x".repeat(GitDocsLogic.FIND_FROM)));
    }

    @Test
    public void aContentsEntryIsPushedInOneStepPerLevelUnderTheTop() {
        assertEquals(0, GitDocsLogic.indent(1));
        assertEquals(28, GitDocsLogic.indent(3));
        assertEquals(0, GitDocsLogic.indent(0));
    }
}
