package us.ninosh.empi;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

public class WeatherThemeTest {
    @Test
    public void weatherCodesPickTheirSlot() {
        assertEquals(WadaVol2.CLEAR, WeatherTheme.slotFor(0, 1));
        assertEquals(WadaVol2.CLEAR, WeatherTheme.slotFor(1, 1));
        assertEquals(WadaVol2.PARTLY, WeatherTheme.slotFor(2, 1));
        assertEquals(WadaVol2.CLOUDY, WeatherTheme.slotFor(3, 1));
        assertEquals(WadaVol2.FOG_NIGHT, WeatherTheme.slotFor(45, 1));
        assertEquals(WadaVol2.RAIN, WeatherTheme.slotFor(53, 1));
        assertEquals(WadaVol2.RAIN, WeatherTheme.slotFor(63, 1));
        assertEquals(WadaVol2.RAIN, WeatherTheme.slotFor(81, 1));
        assertEquals(WadaVol2.STORM, WeatherTheme.slotFor(65, 1));
        assertEquals(WadaVol2.STORM, WeatherTheme.slotFor(82, 1));
        assertEquals(WadaVol2.STORM, WeatherTheme.slotFor(95, 1));
        assertEquals(WadaVol2.STORM, WeatherTheme.slotFor(99, 1));
        assertEquals(WadaVol2.CLOUDY, WeatherTheme.slotFor(73, 1));
    }

    @Test
    public void nightOverridesEveryWeather() {
        for (int code : new int[] {0, 2, 3, 63, 95}) assertEquals(WadaVol2.FOG_NIGHT, WeatherTheme.slotFor(code, 0));
    }

    @Test
    public void withNoWeatherYetTheHourDecides() {
        assertEquals(WadaVol2.FOG_NIGHT, WeatherTheme.byHour(2));
        assertEquals(WadaVol2.CLEAR, WeatherTheme.byHour(6));
        assertEquals(WadaVol2.CLEAR, WeatherTheme.byHour(18));
        assertEquals(WadaVol2.FOG_NIGHT, WeatherTheme.byHour(19));
    }

    @Test
    public void aReadingIsGoodForThirtyMinutes() {
        long t = 1_000_000_000L;
        assertTrue(WeatherTheme.fresh(t, t + 29 * 60_000L));
        assertFalse(WeatherTheme.fresh(t, t + 30 * 60_000L));
        assertFalse(WeatherTheme.fresh(0, t));
        assertFalse(WeatherTheme.fresh(t, t - 1));
    }
}
