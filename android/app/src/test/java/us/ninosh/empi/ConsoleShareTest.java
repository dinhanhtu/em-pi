package us.ninosh.empi;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.json.JSONObject;
import org.junit.Test;

public class ConsoleShareTest {
    private static ConsoleLogic.Run run(String ended, String share) throws Exception {
        return new ConsoleLogic.Run(new JSONObject("{\"id\":\"aaaaaaa1\",\"command\":\"ls\",\"started\":0,\"ended\":" + ended + ",\"exit\":0,\"output\":\"\"" + share + "}"));
    }

    @Test
    public void aRunsLiveLinkComesFromTheListAndHasNoneWhenAbsent() throws Exception {
        ConsoleLogic.Run linked = run("5", ",\"share\":{\"token\":\"tok\",\"expires\":3600000}");
        assertEquals("tok", linked.shareToken);
        assertEquals(3_600_000L, linked.shareExpires);
        assertEquals("", run("5", ",\"share\":null").shareToken);
        assertEquals("", run("5", "").shareToken);
    }

    @Test
    public void minutesLeftRoundUpAndEndWithTheLink() throws Exception {
        ConsoleLogic.Run r = run("5", ",\"share\":{\"token\":\"tok\",\"expires\":3600000}");
        assertEquals(60, ConsoleShare.minutesLeft(r, 0));
        assertEquals(2, ConsoleShare.minutesLeft(r, 3_600_000 - 61_000));
        assertEquals(1, ConsoleShare.minutesLeft(r, 3_600_000 - 1));
        assertEquals(0, ConsoleShare.minutesLeft(r, 3_600_000));
        assertEquals(0, ConsoleShare.minutesLeft(run("5", ""), 0));
    }

    @Test
    public void onlyAFinishedRunWithOutputAndNoLinkCanBeShared() throws Exception {
        assertTrue(ConsoleShare.canShare(run("5", ""), "a\n"));
        assertFalse(ConsoleShare.canShare(run("5", ""), "\u001b[31m\u001b[0m \n"));
        assertFalse(ConsoleShare.canShare(run("null", ""), "a"));
        assertFalse(ConsoleShare.canShare(run("5", ",\"share\":{\"token\":\"t\",\"expires\":1}"), "a"));
    }

    @Test
    public void theLinkIsThePublicAddressWithTheTokenAndNoDoubleSlash() throws Exception {
        assertEquals("https://pc.example.net/s/tok", ConsoleShare.url(ConsoleShare.address("{\"ok\":true,\"url\":\"https://pc.example.net/\",\"tailnet\":null}"), "tok"));
        assertEquals("http://100.1.2.3:4790/s/tok", ConsoleShare.url("http://100.1.2.3:4790", "tok"));
    }
}
