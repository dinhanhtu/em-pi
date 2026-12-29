package us.ninosh.empi;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

public class WadaVol2Test {
    private static final float[] PEAK = {0.58f, 0.38f, 0.42f};

    private static int over(int top, int base, float a) {
        int r = Math.round(((top >> 16) & 0xFF) * a + ((base >> 16) & 0xFF) * (1 - a));
        int g = Math.round(((top >> 8) & 0xFF) * a + ((base >> 8) & 0xFF) * (1 - a));
        int b = Math.round((top & 0xFF) * a + (base & 0xFF) * (1 - a));
        return 0xFF000000 | r << 16 | g << 8 | b;
    }

    @Test
    public void textStaysLegibleOnAGlassCardOverTheBrightestPartOfEveryAurora() {
        Palette p = new Palette(true, 0.5f, true);
        float scrim = (p.surface >>> 24) / 255f;
        for (int tab = 0; tab < 4; tab++) {
            for (int slot = 0; slot < WadaVol2.SLOTS; slot++) {
                int[] look = WadaVol2.look(tab, slot);
                for (int light = 0; light < 3; light++) {
                    int ground = over(look[1 + light], look[WadaVol2.BASE], PEAK[light]);
                    int card = over(p.surface | 0xFF000000, ground, scrim);
                    String where = "tab " + tab + " slot " + slot + " light " + light;
                    assertTrue(where + " muted", WadaVol2.contrast(p.muted, card) >= 4.5);
                    assertTrue(where + " text", WadaVol2.contrast(p.text, card) >= 4.5);
                    assertTrue(where + " accent", WadaVol2.contrast(look[WadaVol2.ACCENT], card) >= 4.5);
                }
            }
        }
    }

    @Test
    public void everyAccentReadsOnItsOwnBaseAndOnTheDock() {
        Palette p = new Palette(true, 0.5f, true);
        for (int tab = 0; tab < 4; tab++) {
            for (int slot = 0; slot < WadaVol2.SLOTS; slot++) {
                int[] look = WadaVol2.look(tab, slot);
                assertTrue(WadaVol2.contrast(look[WadaVol2.ACCENT], look[WadaVol2.BASE]) >= 4.5);
                assertTrue(WadaVol2.contrast(look[WadaVol2.ACCENT], over(look[WadaVol2.ACCENT], p.sheet, 0.16f)) >= 4.5);
            }
        }
    }

    @Test
    public void everyLookIsOpaqueAndOutOfRangeIndicesClamp() {
        for (int tab = 0; tab < 4; tab++) {
            for (int slot = 0; slot < WadaVol2.SLOTS; slot++) {
                for (int c : WadaVol2.look(tab, slot)) assertEquals(0xFF, c >>> 24);
            }
        }
        assertEquals(WadaVol2.look(3, 5), WadaVol2.look(9, 99));
        assertEquals(WadaVol2.look(0, 0), WadaVol2.look(-1, -4));
    }

    @Test
    public void mixKeepsTheBasesAlphaSoGlassStaysTranslucent() {
        assertEquals(0x8C, Palette.mix(0xFFFFFFFF, 0x8C141A20, 0.3f) >>> 24);
        assertEquals(0xFF, Palette.mix(0xFFFFFFFF, 0xFF141A20, 0.3f) >>> 24);
    }
}
