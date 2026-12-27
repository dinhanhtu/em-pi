package us.ninosh.empi;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import org.json.JSONException;
import org.junit.Test;

import java.util.List;

public class SystemStripInfoTest {
    @Test
    public void sizesAndDurationsReadAsTheWebPrintsThem() {
        assertEquals("512 MB", SystemStripInfo.bytesLabel(512L * 1024 * 1024));
        assertEquals("5.5 GB", SystemStripInfo.bytesLabel(5.5 * 1024 * 1024 * 1024));
        assertEquals("120 GB", SystemStripInfo.bytesLabel(120.4 * 1024 * 1024 * 1024));
        assertEquals("59m", SystemStripInfo.minutesLabel(59));
        assertEquals("2h 5m", SystemStripInfo.minutesLabel(125));
        assertEquals("62", SystemStripInfo.num(62.0));
        assertEquals("62.5", SystemStripInfo.num(62.5));
    }

    @Test
    public void aChargingBatteryNeverReadsAsLowButADrainingOneDoes() throws JSONException {
        List<SystemStripInfo.Part> charging = SystemStripInfo.parse("{\"battery\":{\"percent\":8,\"status\":\"Charging\"}}").parts();
        assertEquals("battery 8%", charging.get(0).text);
        assertEquals(0, charging.get(0).tone);
        assertEquals(2, SystemStripInfo.parse("{\"battery\":{\"percent\":8,\"status\":\"Discharging\"}}").parts().get(0).tone);
        assertEquals(1, SystemStripInfo.parse("{\"battery\":{\"percent\":30,\"status\":\"Discharging\"}}").parts().get(0).tone);
    }

    @Test
    public void aHostWithNoSensorShowsNoStripAndAPtyBackendIsRemembered() throws JSONException {
        assertTrue(SystemStripInfo.parse("{}").empty());
        assertNull(SystemStripInfo.parse("{\"panes\":{\"backend\":null}}").paneBackend);
        assertEquals("pty", SystemStripInfo.parse("{\"panes\":{\"backend\":\"pty\"}}").paneBackend);
    }

    @Test
    public void ramAndDiskTonesCountWhatIsLeft() throws JSONException {
        List<SystemStripInfo.Part> parts = SystemStripInfo.parse("{\"memory\":{\"usedBytes\":90,\"totalBytes\":100},\"disk\":{\"freeBytes\":1073741824,\"totalBytes\":107374182400}}").parts();
        assertEquals("RAM 90%", parts.get(0).text);
        assertEquals(2, parts.get(0).tone);
        assertEquals("disk 1.0 GB free", parts.get(1).text);
        assertEquals(2, parts.get(1).tone);
    }
}
