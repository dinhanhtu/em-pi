package us.ninosh.empi;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.json.JSONObject;
import org.junit.Test;

public class PcPhonesTest {
    private static final String LOCK = "{\"targets\":[{\"ip\":\"192.168.88.135\",\"label\":\"Xiaomi 14\",\"mac\":\"96:22:AF:CA:3B:4D\"},{\"ip\":\"192.168.88.9\",\"label\":\"\",\"mac\":\"\"}],"
        + "\"neighbors\":[{\"ip\":\"192.168.88.1\",\"mac\":\"78:9a:18:bc:e9:13\",\"reached_secs\":0,\"state\":\"REACHABLE\"},"
        + "{\"ip\":\"192.168.88.77\",\"mac\":\"96:22:af:ca:3b:4d\",\"reached_secs\":125,\"state\":\"STALE\"},"
        + "{\"ip\":\"192.168.88.50\",\"mac\":\"\",\"reached_secs\":null,\"state\":\"FAILED\",\"name\":\"Printer\"}]}";

    @Test
    public void aPairedPhoneIsMatchedToTheDeviceSeenByItsAddressEvenWhenTheCaseAndIpDiffer() throws Exception {
        PcPhones ph = PcPhones.parse(LOCK);
        assertEquals("Xiaomi 14 192.168.88.135 (96:22:AF:CA:3B:4D) \u00b7 reached 2 min ago", ph.pairedLine(ph.targets.get(0)));
    }

    @Test
    public void aPairedPhoneNeverSeenHasNoReachedPart() throws Exception {
        PcPhones ph = PcPhones.parse(LOCK);
        assertEquals("192.168.88.9", ph.pairedLine(ph.targets.get(1)));
    }

    @Test
    public void aDeviceWithoutAnAnswerShowsItsKernelState() throws Exception {
        PcPhones ph = PcPhones.parse(LOCK);
        assertEquals("Printer 192.168.88.50 \u00b7 failed", ph.neighborLine(ph.neighbors.get(2)));
        assertEquals("192.168.88.1 (78:9a:18:bc:e9:13) \u00b7 reached 0 s ago", ph.neighborLine(ph.neighbors.get(0)));
    }

    @Test
    public void aPairedDeviceTakesItsPairedNameAndCountsAsPaired() throws Exception {
        PcPhones ph = PcPhones.parse(LOCK);
        assertTrue(ph.isPaired(ph.neighbors.get(1)));
        assertFalse(ph.isPaired(ph.neighbors.get(0)));
        assertEquals("Xiaomi 14", ph.nameOf(ph.neighbors.get(1)));
    }

    @Test
    public void agoRoundsToTheLargestUnit() {
        assertEquals("", PcPhones.ago(-1));
        assertEquals("59 s ago", PcPhones.ago(59));
        assertEquals("1 min ago", PcPhones.ago(60));
        assertEquals("2 h ago", PcPhones.ago(7200));
        assertEquals("3 d ago", PcPhones.ago(3 * 86400));
    }

    @Test
    public void pairingSendsTheDevicesAddressesAndItsName() throws Exception {
        PcPhones ph = PcPhones.parse(LOCK);
        JSONObject b = new JSONObject(ph.pairBody(ph.neighbors.get(1)));
        assertEquals("pair", b.getString("action"));
        assertEquals("192.168.88.77", b.getString("ip"));
        assertEquals("96:22:af:ca:3b:4d", b.getString("mac"));
        assertEquals("Xiaomi 14", b.getString("label"));
    }

    @Test
    public void theOtherBodiesCarryOnlyWhatPcnodeReads() throws Exception {
        assertEquals("unpair", new JSONObject(PcPhones.unpairBody("1.2.3.4")).getString("action"));
        JSONObject n = new JSONObject(PcPhones.nameBody("aa:bb", ""));
        assertEquals("name", n.getString("action"));
        assertEquals("", n.getString("label"));
        assertEquals("pair_phone", new JSONObject(PcPhones.findBody()).getString("action"));
        assertEquals("scan", new JSONObject(PcPhones.scanBody()).getString("action"));
    }

    @Test
    public void summaryCountsThePairedPhones() throws Exception {
        assertEquals("2 phones paired", PcPhones.parse(LOCK).summary());
        assertEquals("1 phone paired", PcPhones.parse("{\"targets\":[{\"ip\":\"1.1.1.1\"}]}").summary());
        assertTrue(PcPhones.parse("{}").summary().startsWith("No phone paired"));
    }
}
