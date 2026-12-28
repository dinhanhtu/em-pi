package us.ninosh.empi;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import org.junit.Test;

public class ReadNewTest {
    private static PaneTxEntry e(String id, String kind, String text) {
        return new PaneTxEntry(id, "", kind, text, null, false, Collections.<String>emptyList(), 0L, null);
    }

    private static PaneTxEntry a(String id, String text) {
        return e(id, PaneTxEntry.ASSISTANT, text);
    }

    @Test
    public void onlyAgentMessagesAfterTheTailAreNewAndTheTailMoves() {
        List<PaneTxEntry> list = Arrays.asList(a("1", "old"), e("2", PaneTxEntry.USER, "q"), a("3", "**fresh** one"), e("4", PaneTxEntry.TOOL, "ls"), a("5", "two"));
        ReadNew.Found f = ReadNew.since(list, "2");
        assertEquals(Arrays.asList("fresh one", "two"), f.texts);
        assertEquals("5", f.tail);
    }

    @Test
    public void aTailThatIsGoneReadsNothingButFollowsTheEnd() {
        ReadNew.Found f = ReadNew.since(Arrays.asList(a("8", "x"), a("9", "y")), "1");
        assertTrue(f.texts.isEmpty());
        assertEquals("9", f.tail);
        assertTrue(ReadNew.since(Arrays.asList(a("8", "x")), null).texts.isEmpty());
    }

    @Test
    public void aLongSilenceReadsOnlyTheNewestFew() {
        List<PaneTxEntry> list = new ArrayList<>();
        list.add(a("0", "start"));
        for (int i = 1; i <= 5; i++) list.add(a("" + i, "m" + i));
        assertEquals(Arrays.asList("m3", "m4", "m5"), ReadNew.since(list, "0").texts);
    }

    @Test
    public void aMessageWithNothingToSayIsSkipped() {
        List<PaneTxEntry> list = Arrays.asList(a("1", "seen"), a("2", " \t "), a("3", "```\ncode\n```"));
        assertEquals(Arrays.asList("Code block omitted."), ReadNew.since(list, "1").texts);
    }

    @Test
    public void theLastMessageIsTheAgentsNotTheTools() {
        assertEquals("answer", ReadNew.lastWords(Arrays.asList(a("1", "first"), a("2", "answer"), e("3", PaneTxEntry.TOOL, "ls"))));
        assertEquals("", ReadNew.lastWords(Arrays.asList(e("1", PaneTxEntry.USER, "hi"))));
        assertNull(ReadNew.lastId(Collections.<PaneTxEntry>emptyList()));
    }
}
