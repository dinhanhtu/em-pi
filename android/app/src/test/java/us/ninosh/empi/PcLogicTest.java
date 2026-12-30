package us.ninosh.empi;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.json.JSONObject;
import org.junit.Test;

import java.util.List;

public class PcLogicTest {
    private static final String STATE = "{\"sink\":{\"volume\":0.45,\"muted\":false},\"source\":{\"volume\":1.0,\"muted\":true},"
        + "\"brightness\":{\"value\":120,\"max\":255,\"pct\":47.2},\"monitors\":[{\"name\":\"eDP-1\",\"disabled\":false},{\"name\":\"HDMI-A-1\",\"disabled\":true},{\"name\":\"\"}],\"camera\":true}";

    @Test
    public void stateReadsLevelsBrightnessAndMonitors() throws Exception {
        PcLogic.State s = PcLogic.parseState(STATE);
        assertEquals(45, s.sink.pct);
        assertFalse(s.sink.muted);
        assertEquals(100, s.source.pct);
        assertTrue(s.source.muted);
        assertEquals(47, s.brightness);
        assertTrue(s.camera);
        assertEquals(2, s.monitors.size());
        assertTrue(s.monitors.get(1).off);
    }

    @Test
    public void aSinkLouderThanFullKeepsItsRealPercent() throws Exception {
        assertEquals(150, PcLogic.parseState("{\"sink\":{\"volume\":1.5,\"muted\":false}}").sink.pct);
    }

    @Test
    public void volumeIsSentAsAFractionAndMuteAsAFlag() throws Exception {
        JSONObject v = new JSONObject(PcLogic.volumeBody(PcLogic.SINK, 45));
        assertEquals("@DEFAULT_AUDIO_SINK@", v.getString("device"));
        assertEquals(0.45, v.getDouble("pct"), 1e-9);
        JSONObject m = new JSONObject(PcLogic.muteBody(PcLogic.SOURCE, true));
        assertTrue(m.getBoolean("mute"));
        assertFalse(m.has("pct"));
    }

    @Test
    public void displayAndLockBodiesCarryWhatThePanelSends() throws Exception {
        JSONObject d = new JSONObject(PcLogic.displayBody("HDMI-A-1", false));
        assertEquals("off", d.getString("action"));
        assertEquals("HDMI-A-1", d.getString("name"));
        assertEquals("on", new JSONObject(PcLogic.displayBody("eDP-1", true)).getString("action"));
        JSONObject a = new JSONObject(PcLogic.lockFlagBody("auto_unlock", true));
        assertEquals("auto_unlock", a.getString("action"));
        assertTrue(a.getBoolean("value"));
        assertEquals(5, new JSONObject(PcLogic.micBody(5)).getInt("seconds"));
        assertEquals(30, new JSONObject(PcLogic.brightnessBody(30)).getInt("pct"));
    }

    @Test
    public void lockLineSaysLockedAwayAndHowManyPhones() throws Exception {
        PcLogic.Lock l = PcLogic.parseLock("{\"enabled\":true,\"present\":false,\"locked\":true,\"targets\":[{\"ip\":\"1\"},{\"ip\":\"2\"}]}");
        assertEquals("LOCKED \u00b7 phone away \u00b7 2 phones paired", PcLogic.lockLine(l));
        assertEquals("Unlocked \u00b7 proximity lock off", PcLogic.lockLine(PcLogic.parseLock("{\"enabled\":false,\"targets\":[]}")));
    }

    @Test
    public void lockAfterIsClampedToThePanelsRangeAndSentAsSeconds() throws Exception {
        assertEquals(90, PcLogic.graceSeconds(" 90 "));
        assertEquals(15, PcLogic.graceSeconds("3"));
        assertEquals(600, PcLogic.graceSeconds("99999"));
        assertEquals(-1, PcLogic.graceSeconds(""));
        assertEquals(-1, PcLogic.graceSeconds("1.5"));
        assertEquals(-1, PcLogic.graceSeconds("99999999999"));
        JSONObject b = new JSONObject(PcLogic.graceBody(120));
        assertEquals("grace", b.getString("action"));
        assertEquals(120, b.getInt("grace_secs"));
        assertEquals(45, PcLogic.parseLock("{\"grace_secs\":45}").graceSecs);
        assertEquals(0, PcLogic.parseLock("{}").graceSecs);
    }

    @Test
    public void systemLinesCoverTheMachineAndWhatIsSlowingIt() throws Exception {
        List<String> l = PcLogic.systemLines("{\"cpu\":{\"pct\":42.4,\"cores\":8},\"memory\":{\"used\":8589934592,\"total\":17179869184,\"swap_used\":0,\"swap_total\":0},"
            + "\"hottest\":{\"label\":\"Package\",\"celsius\":71.6},\"battery\":{\"pct\":80,\"charging\":true},\"net\":{\"iface\":\"wlan0\",\"rx_bps\":2097152,\"tx_bps\":10240},"
            + "\"why\":{\"headline\":\"Busy: cargo\",\"findings\":[{\"title\":\"cargo\",\"sentence\":\"uses most of the CPU\",\"who\":\"build\"}]}}");
        assertEquals("CPU 42% \u00b7 8 cores", l.get(0));
        assertEquals("Memory 8.0 / 16.0 GiB", l.get(1));
        assertEquals("Hottest Package 72\u00b0C", l.get(2));
        assertEquals("Battery 80% charging", l.get(3));
        assertEquals("wlan0 \u21932.0 MB/s \u219110 KB/s", l.get(4));
        assertEquals("Busy: cargo", l.get(5));
        assertEquals("cargo (build): uses most of the CPU", l.get(6));
    }

    @Test
    public void anErrorAnswerGivesNoLines() throws Exception {
        assertTrue(PcLogic.systemLines("{\"error\":\"sampling failed\"}").isEmpty());
    }

    @Test
    public void aMissingPanelIsToldApartFromAnUnreachableServer() {
        assertTrue(PcLogic.words(new NativeApi.Refusal("x", 404)).contains("EM_PCNODE_URL"));
        assertEquals("The PC sidecar is not running.", PcLogic.words(new NativeApi.Refusal("The PC sidecar is not running.", 502)));
        assertTrue(PcLogic.words(new java.io.IOException("timeout")).startsWith("Not reachable."));
    }
}
