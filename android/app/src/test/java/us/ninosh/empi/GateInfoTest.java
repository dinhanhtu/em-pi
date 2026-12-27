package us.ninosh.empi;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import org.json.JSONException;
import org.junit.Test;

import java.time.Instant;
import java.util.Arrays;
import java.util.HashSet;
import java.util.List;

public class GateInfoTest {
    private static final long NOW = Instant.parse("2025-01-01T12:00:00Z").toEpochMilli();

    private static GateInfo gate(String fields) throws JSONException {
        List<GateInfo> gates = GateInfo.parse("{\"ok\":true,\"gates\":[{\"id\":\"g1\",\"routine\":\"nightly\",\"title\":\"T\"," + fields + "}]}");
        return gates.get(0);
    }

    private static HashSet<String> set(String... ids) {
        return new HashSet<>(Arrays.asList(ids));
    }

    private static final String AB = "\"options\":[{\"id\":\"a\",\"label\":\"A\"},{\"id\":\"b\",\"label\":\"B\",\"detail\":null}]";

    @Test
    public void aSingleChoiceTakesExactlyOneKnownOption() throws JSONException {
        GateInfo g = gate(AB + ",\"min\":1");
        assertFalse(g.selectionValid(set()));
        assertTrue(g.selectionValid(set("a")));
        assertFalse(g.selectionValid(set("a", "b")));
        assertFalse(g.selectionValid(set("zzz")));
    }

    @Test
    public void aMultipleChoiceNeedsItsMinimum() throws JSONException {
        GateInfo g = gate(AB + ",\"multi\":true,\"min\":2");
        assertFalse(g.selectionValid(set("a")));
        assertTrue(g.selectionValid(set("a", "b")));
        assertTrue(gate(AB + ",\"multi\":true").selectionValid(set()));
    }

    @Test
    public void typedTextIsCountedAsTheServerCountsIt() throws JSONException {
        GateInfo g = gate("\"input\":\"text\",\"min\":3,\"max\":5");
        assertFalse(g.textValid(" ab "));
        assertTrue(g.textValid(" abc "));
        assertFalse(g.textValid("abcdef"));
        // one emoji is one character, though two UTF-16 units
        assertTrue(g.textValid("\uD83D\uDE00\uD83D\uDE00\uD83D\uDE00"));
        assertEquals("at least 3 characters \u00b7 2 of 5", g.textHint("ab"));
        assertEquals("at least 1 character \u00b7 0 of 2000", gate("\"input\":\"text\",\"min\":1").textHint(""));
        assertEquals("4 of 2000", gate("\"input\":\"text\"").textHint("abcd"));
    }

    @Test
    public void approveAndOkQuestionsGetTheirOwnLayouts() throws JSONException {
        GateInfo approve = gate("\"options\":[{\"id\":\"approve\",\"label\":\"Approve\"},{\"id\":\"deny\",\"label\":\"Deny\"}]");
        assertTrue(approve.approve());
        assertFalse(approve.ack());
        GateInfo ok = gate("\"options\":[{\"id\":\"ok\",\"label\":\"OK\"}]");
        assertTrue(ok.ack());
        assertFalse(gate(AB).approve());
    }

    @Test
    public void timeLeftIsRoundedUpToTheMinute() throws JSONException {
        assertEquals("expires in 3h 12m", gate("\"expires\":\"2025-01-01T15:12:00Z\"").expiresLabel(NOW));
        assertEquals("expires in 31m", gate("\"expires\":\"2025-01-01T12:30:30Z\"").expiresLabel(NOW));
        assertEquals("expires in 1h", gate("\"expires\":\"2025-01-01T13:00:00Z\"").expiresLabel(NOW));
        assertEquals("expires in 1m", gate("\"expires\":\"2025-01-01T12:00:01Z\"").expiresLabel(NOW));
        assertEquals("expired", gate("\"expires\":\"2025-01-01T12:00:00Z\"").expiresLabel(NOW));
        assertNull(gate("\"expires\":null").expiresLabel(NOW));
        assertNull(gate("\"expires\":\"soon\"").expiresLabel(NOW));
    }

    @Test
    public void howLongAQuestionHasWaited() throws JSONException {
        assertEquals("asked 1h ago", gate("\"created\":\"2025-01-01T11:00:00Z\"").askedLabel(NOW));
        assertEquals("asked just now", gate("\"created\":\"2025-01-01T11:59:30Z\"").askedLabel(NOW));
        assertNull(gate("\"status\":\"open\"").askedLabel(NOW));
    }

    @Test
    public void closedQuestionsSayWhatWasChosen() throws JSONException {
        assertEquals("a, b", gate("\"status\":\"answered\",\"answer\":{\"selected\":[\"a\",\"b\"]}").answered);
        assertEquals("hello", gate("\"status\":\"answered\",\"answer\":{\"text\":\"hello\"}").answered);
        assertEquals("expired", gate("\"status\":\"expired\"").answered);
        String longText = new String(new char[70]).replace('\0', 'x');
        assertEquals(longText.substring(0, 60) + "\u2026", gate("\"status\":\"answered\",\"answer\":{\"text\":\"" + longText + "\"}").answered);
        assertFalse(gate("\"status\":\"answered\"").open());
    }

    @Test
    public void aQuestionWithAnUnsafeIdIsNotListed() throws JSONException {
        assertTrue(GateInfo.parse("{\"gates\":[{\"id\":\"../x\"},{\"id\":\"a b\"},{\"id\":\"ok.1@x:y-z\"}]}").size() == 1);
    }

    @Test
    public void refusalsThatMeanTheQuestionIsGoneStopTheButtons() {
        assertTrue(GateInfo.gone("expired"));
        assertTrue(GateInfo.gone("not open"));
        assertFalse(GateInfo.gone("Pick at least 2"));
        assertEquals("Pick at least 2", GateInfo.refusal("Pick at least 2"));
        assertEquals("This question expired before your answer reached it.", GateInfo.refusal("expired"));
    }
}
