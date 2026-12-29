package us.ninosh.empi;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotEquals;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertSame;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

public class LightThemeTest {
    private static void atLeast(String what, double min, int a, int b) {
        double c = WadaVol2.contrast(a, b);
        assertTrue(what + " " + Integer.toHexString(a) + " on " + Integer.toHexString(b) + " is " + c, c >= min);
    }

    @Test
    public void inkAndButtonsReadOnEveryThemeInEveryWeather() {
        for (LightTheme t : LightTheme.ALL) {
            Palette p = new Palette(false, 1f, true, t);
            atLeast(t.name + " button", 4.5, p.accentFg, p.accent);
            atLeast(t.name + " button end", 4.5, p.accentFg, p.accentEnd);
            atLeast(t.name + " bubble", 7, p.text, p.userBubble);
            for (int slot = 0; slot < WadaVol2.SLOTS; slot++) {
                int[] look = t.look(slot);
                atLeast(t.name + " text " + slot, 7, p.text, look[0]);
                atLeast(t.name + " muted " + slot, 4.5, p.muted, look[0]);
                atLeast(t.name + " accent text " + slot, 4.5, p.accentText, look[0]);
                // bare ground under a light at its peak, where a heading or a caption can sit between cards
                for (int i = 0; i < 3; i++) {
                    int under = Palette.mix(look[i + 1], look[0], t.alpha[i]);
                    atLeast(t.name + " muted over light " + i + " slot " + slot, 4.5, p.muted, under);
                    atLeast(t.name + " dock text over light " + i + " slot " + slot, 6, p.dockText, under);
                    atLeast(t.name + " warn over light " + i + " slot " + slot, 4.5, p.warn, under);
                    atLeast(t.name + " bad over light " + i + " slot " + slot, 4.5, p.bad, under);
                }
                atLeast(t.name + " dock text on the dock", 7, p.dockText, p.sheet);
            }
        }
    }

    @Test
    public void pillsAndBadgesReadOnTheirOwnFill() {
        for (LightTheme t : LightTheme.ALL) {
            atLeast(t.name + " busy", 4.5, t.busyInk, t.busy);
            atLeast(t.name + " ready", 4.5, t.readyInk, t.ready);
            atLeast(t.name + " pill on", 4.5, t.pillOnInk, t.pillOn);
            for (int slot = 0; slot < WadaVol2.SLOTS; slot++) {
                int ground = t.look(slot)[0];
                atLeast(t.name + " pill off " + slot, 7, t.pillOffInk, Palette.mix(t.pillOff, ground, (t.pillOff >>> 24) / 255f));
            }
        }
    }

    @Test
    public void weatherWashesTheGroundAndTheLightsButNeverMakesThemDark() {
        for (LightTheme t : LightTheme.ALL) {
            int[] clear = t.look(WadaVol2.CLEAR);
            int[] storm = t.look(WadaVol2.STORM);
            assertNotEquals(clear[0], storm[0]);
            assertNotEquals(clear[1], storm[1]);
            for (int slot = 0; slot < WadaVol2.SLOTS; slot++) {
                int[] look = t.look(slot);
                assertEquals(4, look.length);
                for (int c : look) {
                    assertEquals(0xFF000000, c & 0xFF000000);
                    assertTrue("a light theme stays light: " + Integer.toHexString(c), WadaVol2.contrast(c, 0xFF000000) > 10);
                }
            }
        }
    }

    @Test
    public void anOutOfRangeSlotIsClamped() {
        LightTheme t = LightTheme.ALL[0];
        assertEquals(t.look(0)[0], t.look(-3)[0]);
        assertEquals(t.look(WadaVol2.SLOTS - 1)[0], t.look(99)[0]);
    }

    @Test
    public void variantZeroIsTheDarkAuroraAndTheRestAreTheLightThemesInOrder() {
        assertNull(LightTheme.of(0));
        assertSame(LightTheme.ALL[0], LightTheme.of(1));
        assertSame(LightTheme.ALL[3], LightTheme.of(4));
        assertSame(LightTheme.ALL[3], LightTheme.of(9));
    }

    @Test
    public void aLightThemeIsGlassButNeverDarkEvenInSystemNightMode() {
        Palette p = new Palette(true, 1f, true, LightTheme.ALL[1]);
        assertTrue(p.glass);
        assertFalse(p.dark);
        assertEquals(0, p.page);
        assertEquals(LightTheme.ALL[1].surface, p.surface);
        Palette dark = new Palette(false, 1f, true);
        assertTrue(dark.dark);
        assertNull(dark.light);
    }
}
