package us.ninosh.empi;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;

import org.junit.Test;

import java.util.List;

public class DevicesLogicTest {
    private static final long HOUR = 3_600_000L;

    @Test
    public void parseReadsTheListAndWhichDeviceIsThisOne() throws Exception {
        List<DevicesLogic.Device> l = DevicesLogic.parse("{\"ok\":true,\"devices\":[{\"id\":\"ab12\",\"name\":\"Pixel\",\"createdAt\":5,\"lastSeen\":9,\"current\":true},"
            + "{\"id\":\"cd34\",\"name\":\"Firefox\",\"createdAt\":1,\"lastSeen\":2,\"current\":false}]}");
        assertEquals(2, l.size());
        assertEquals("ab12", l.get(0).id);
        assertEquals(true, l.get(0).current);
        assertEquals(1, DevicesLogic.others(l));
    }

    @Test
    public void routeNamesTheWayTheServerWasReached() {
        assertEquals("This PC", DevicesLogic.route("127.0.0.1", null, null).label);
        assertEquals("Tailscale", DevicesLogic.route("travis.tail1234.ts.net", null, null).label);
        assertEquals("Tailscale", DevicesLogic.route("100.89.17.83", "em-pi.ninosh.us", null).label);
        assertEquals("Local network", DevicesLogic.route("192.168.1.5", "em-pi.ninosh.us", null).label);
        assertEquals("Another address", DevicesLogic.route("100.200.1.1", null, null).label);
    }

    @Test
    public void thePublicTunnelSuggestsTheTailnetAddressOnlyWhenOneIsKnown() {
        DevicesLogic.Route known = DevicesLogic.route("EM-PI.ninosh.us", "em-pi.ninosh.us", "travis.ts.net-x");
        assertEquals("Public tunnel", known.label);
        assertEquals("em-pi.ninosh.us", known.host);
        assertEquals(true, known.hint.contains("travis.ts.net-x"));
        assertNull(DevicesLogic.route("em-pi.ninosh.us", "em-pi.ninosh.us", null).hint);
    }

    @Test
    public void hostOfIgnoresAbsentAndBrokenAddresses() {
        assertEquals("a.b", DevicesLogic.hostOf("https://a.b:4790/x"));
        assertNull(DevicesLogic.hostOf(""));
        assertNull(DevicesLogic.hostOf("null"));
        assertNull(DevicesLogic.hostOf(null));
    }

    @Test
    public void questionsWarnWhenItIsThisDeviceAndCountTheOthers() {
        DevicesLogic.Device mine = new DevicesLogic.Device("a", "Pixel", 0, 0, true);
        DevicesLogic.Device other = new DevicesLogic.Device("b", "Firefox", 0, 0, false);
        assertEquals("Revoke Pixel? That is this device: it is signed out.", DevicesLogic.revokeQuestion(mine));
        assertEquals("Revoke Firefox? It is signed out.", DevicesLogic.revokeQuestion(other));
        assertEquals("Revoke the other 3 devices? They are signed out; this one stays.", DevicesLogic.revokeOthersQuestion(3));
        assertEquals("Revoke the other device? It is signed out; this one stays.", DevicesLogic.revokeOthersQuestion(1));
        assertEquals("Paired 1h ago \u00b7 last seen just now", DevicesLogic.sub(new DevicesLogic.Device("c", "x", 99 * HOUR, 100 * HOUR, false), 100 * HOUR));
    }

    @Test
    public void pairingCodeIsReadAndItsCountdownShowsMinutesAndPaddedSeconds() throws Exception {
        DevicesLogic.Pairing code = DevicesLogic.parsePairing("{\"ok\":true,\"url\":\"https://h.ts.net/pair?code=abc\",\"expiresIn\":120}");
        assertEquals("https://h.ts.net/pair?code=abc", code.url);
        assertEquals(120, code.expiresIn);
        assertEquals("2:00", DevicesLogic.countdown(120));
        assertEquals("1:05", DevicesLogic.countdown(65));
        assertEquals("0:09", DevicesLogic.countdown(9));
        assertEquals("0:00", DevicesLogic.countdown(-3));
    }
}
