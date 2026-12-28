package us.ninosh.empi;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

import java.util.Arrays;
import java.util.List;

import us.ninosh.empi.ExplorerData.Dir;
import us.ninosh.empi.ExplorerData.Entry;

public class ExplorerLogicTest {
    private static Dir dir(String entries, boolean truncated) throws Exception {
        return new Dir("{\"root\":\"/h/app\",\"rootName\":\"app\",\"path\":\"src\",\"entries\":[" + entries + "],\"truncated\":" + truncated + "}");
    }

    private static final String SRC = "{\"name\":\"util\",\"path\":\"src/util\",\"kind\":\"dir\",\"size\":0,\"mtime\":5}";
    private static final String A = "{\"name\":\"Alpha.ts\",\"path\":\"src/Alpha.ts\",\"kind\":\"file\",\"size\":100,\"mtime\":10}";
    private static final String B = "{\"name\":\"beta.test.ts\",\"path\":\"src/beta.test.ts\",\"kind\":\"file\",\"size\":9000,\"mtime\":30}";

    @Test
    public void breadcrumbsStartAtTheProjectAndKeepEachFoldersPath() {
        List<String[]> c = ExplorerLogic.crumbs("app", "src/util/deep");
        assertEquals(4, c.size());
        assertEquals("app", c.get(0)[0]);
        assertEquals("", c.get(0)[1]);
        assertEquals("src/util", c.get(2)[1]);
        assertEquals("deep", c.get(3)[0]);
        assertEquals(1, ExplorerLogic.crumbs("app", "").size());
    }

    @Test
    public void theParentOfATopLevelNameIsTheRootAndTheRootHasNone() {
        assertEquals("src", ExplorerLogic.parent("src/a.ts"));
        assertEquals("", ExplorerLogic.parent("a.ts"));
        assertNull(ExplorerLogic.parent(""));
        assertEquals("/h/app/src/a.ts", ExplorerLogic.absolute("/h/app/", "src/a.ts"));
        assertEquals("/h/app", ExplorerLogic.absolute("/h/app", ""));
    }

    @Test
    public void everyTypedWordMustBeInTheNameInAnyCaseAndOrder() throws Exception {
        Dir d = dir(SRC + "," + A + "," + B, false);
        assertEquals(3, ExplorerLogic.filter(d.entries, "  ").size());
        assertEquals(1, ExplorerLogic.filter(d.entries, "TEST beta").size());
        assertEquals(0, ExplorerLogic.filter(d.entries, "alpha beta").size());
    }

    @Test
    public void sortingKeepsFoldersFirstAndOrdersFilesByTimeOrSize() throws Exception {
        List<Entry> e = dir(A + "," + SRC + "," + B, false).entries;
        assertEquals("util", ExplorerLogic.sort(e, "newest").get(0).name);
        assertEquals("beta.test.ts", ExplorerLogic.sort(e, "newest").get(1).name);
        assertEquals("beta.test.ts", ExplorerLogic.sort(e, "largest").get(1).name);
        assertEquals("Alpha.ts", ExplorerLogic.sort(e, "name").get(0).name);
        assertEquals("name", ExplorerLogic.order("junk"));
        assertEquals("newest", ExplorerLogic.nextOrder("name"));
        assertEquals("name", ExplorerLogic.nextOrder("largest"));
    }

    @Test
    public void aFolderHoldingOnlyOneFolderIsFollowedButATruncatedOrMixedOneIsNot() throws Exception {
        assertEquals("src/util", ExplorerLogic.soleChild(dir(SRC, false)));
        assertNull(ExplorerLogic.soleChild(dir(SRC, true)));
        assertNull(ExplorerLogic.soleChild(dir(SRC + "," + A, false)));
        assertNull(ExplorerLogic.soleChild(dir(A, false)));
    }

    @Test
    public void aChangeMarksTheFileItsFoldersAndAnythingInsideANewFolder() throws Exception {
        List<Entry> e = dir(SRC + "," + A, false).entries;
        List<String> changed = Arrays.asList("src/util/x.ts", "fresh/");
        assertTrue(ExplorerLogic.isChanged(changed, e.get(0)));
        assertFalse(ExplorerLogic.isChanged(changed, e.get(1)));
        assertTrue(ExplorerLogic.isChanged(Arrays.asList("fresh/"), new Entry("a", "fresh/sub/a", false, 0, 0, false)));
    }

    @Test
    public void changedRowsAreSortedAndNewFoldersAreMarkedAndCut() {
        List<String> rows = ExplorerLogic.changedRows(Arrays.asList("z.ts", "new/", "a.ts"));
        assertEquals(Arrays.asList("a.ts", "dir:new", "z.ts"), rows);
        String[] many = new String[ExplorerLogic.MAX_CHANGED_ROWS + 5];
        for (int i = 0; i < many.length; i++) many[i] = "f" + i;
        assertEquals(ExplorerLogic.MAX_CHANGED_ROWS, ExplorerLogic.changedRows(Arrays.asList(many)).size());
    }

    @Test
    public void markdownAndPictureFilesAreToldByTheirExtension() {
        assertTrue(ExplorerLogic.isMarkdown("docs/README.MD"));
        assertFalse(ExplorerLogic.isMarkdown("md.txt"));
        assertTrue(ExplorerLogic.isImage("a/b.JPEG"));
        assertFalse(ExplorerLogic.isImage("a/b.svg.txt"));
    }

    @Test
    public void addressesEncodeThePathAndAskForTheEndOrTheBytes() {
        String base = ExplorerLogic.base("rx:19ed04");
        assertEquals("/api/panes/rx%3A19ed04/explorer", base);
        assertEquals(base, ExplorerLogic.dirPath(base, ""));
        assertEquals(base + "?path=my%20dir%2Fx", ExplorerLogic.dirPath(base, "my dir/x"));
        assertEquals(base + "/file?path=a%26b.txt&tail=1", ExplorerLogic.filePath(base, "a&b.txt", true));
        assertEquals(base + "/file?path=a.png&inline=1", ExplorerLogic.bytesPath(base, "a.png", "inline"));
    }

    @Test
    public void recentFilesShowTheirNameAndTheWholePathOnlyWhenTwoShareOne() {
        assertEquals(Arrays.asList("a.ts", "README.md"), ExplorerLogic.recentLabels(Arrays.asList("src/a.ts", "README.md")));
        assertEquals(Arrays.asList("src/index.ts", "docs/index.ts", "a.ts"), ExplorerLogic.recentLabels(Arrays.asList("src/index.ts", "docs/index.ts", "a.ts")));
        assertTrue(ExplorerLogic.recentLabels(Arrays.asList()).isEmpty());
    }

    @Test
    public void sizesReadInBytesKilobytesAndMegabytes() {
        assertEquals("12 B", ExplorerLogic.sizeText(12));
        assertEquals("2 KB", ExplorerLogic.sizeText(2048));
        assertEquals("1.5 MB", ExplorerLogic.sizeText(1572864));
    }

    @Test
    public void aFileLinkIsAskedByItsAbsolutePathAndMissingWhenTheServerHasNone() {
        assertEquals("/api/file-link?path=%2Fh%2Fapp%2Fa%20b.ts", ExplorerLogic.linkPath("/h/app/a b.ts"));
        assertEquals("https://files.example/app/a.ts", ExplorerData.link("{\"ok\":true,\"url\":\"https://files.example/app/a.ts\"}"));
        assertNull(ExplorerData.link("{\"ok\":true,\"url\":null}"));
        assertNull(ExplorerData.link("not json"));
    }

    @Test
    public void aFileAnswerKeepsItsTextAndWhetherItWasCut() throws Exception {
        ExplorerData.File f = new ExplorerData.File("{\"path\":\"a.log\",\"size\":300000,\"mtime\":1,\"binary\":false,\"text\":\"end\",\"truncated\":true,\"tail\":true}");
        assertTrue(f.truncated && f.tail);
        assertEquals("end", f.text);
        List<ExplorerData.Hit> hits = ExplorerData.hits("{\"matches\":[{\"path\":\"src\",\"name\":\"src\",\"kind\":\"dir\"},{\"path\":\"a.ts\",\"name\":\"a.ts\",\"kind\":\"file\"}],\"truncated\":true}", "matches");
        assertTrue(hits.get(0).dir);
        assertFalse(hits.get(1).dir);
        assertTrue(ExplorerData.truncated("{\"truncated\":true}"));
        assertTrue(ExplorerData.changed("not json").isEmpty());
    }
}
