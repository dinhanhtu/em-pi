package us.ninosh.empi;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

import java.util.List;

public class ConsoleFilesTest {
    @Test
    public void aPlainPathIsLeftBareAndAnythingElseIsQuoted() {
        assertEquals("src/app-1.ts", ConsoleFiles.shellWord("src/app-1.ts"));
        assertEquals("'my file.txt'", ConsoleFiles.shellWord("my file.txt"));
        assertEquals("'it'\\''s.txt'", ConsoleFiles.shellWord("it's.txt"));
        assertEquals("'a;rm -rf x'", ConsoleFiles.shellWord("a;rm -rf x"));
    }

    @Test
    public void aPathIsSpacedFromTheWordsBesideItOnlyWhereTheyWouldTouch() {
        ConsoleFiles.Edit e = ConsoleFiles.insert("cat  | wc", 4, 4, "a.txt", true);
        assertEquals("cat a.txt | wc", e.value);
        assertEquals(9, e.caret);
        ConsoleFiles.Edit end = ConsoleFiles.insert("cat", 3, 3, "a.txt", true);
        assertEquals("cat a.txt", end.value);
        assertEquals(9, end.caret);
        ConsoleFiles.Edit start = ConsoleFiles.insert("", 0, 0, "a.txt", true);
        assertEquals("a.txt", start.value);
    }

    @Test
    public void aSelectionIsReplacedAndABackwardsOneCountsToo() {
        assertEquals("rm x.log -f", ConsoleFiles.insert("rm OLD -f", 6, 3, "x.log", true).value);
        assertEquals("||", ConsoleFiles.insert("|", 1, 1, "|", false).value);
    }

    @Test
    public void theRecentListKeepsItsOrderAndDropsAnEntryWithNoPath() throws Exception {
        List<ConsoleFiles.Recent> files = ConsoleFiles.parse(
            "{\"ok\":true,\"files\":[{\"path\":\"b.ts\",\"mtime\":2000,\"size\":2048},{\"mtime\":1},{\"path\":\"a.ts\",\"mtime\":1000,\"size\":10}]}");
        assertEquals(2, files.size());
        assertEquals("b.ts", files.get(0).path);
        assertEquals(2048, files.get(0).size);
        assertEquals("a.ts", files.get(1).path);
        assertTrue(ConsoleFiles.label(files.get(0), 2000 + 3 * 3600_000L).startsWith("2 KB"));
        assertTrue(ConsoleFiles.label(files.get(0), 2000 + 3 * 3600_000L).endsWith("3h"));
    }
}
