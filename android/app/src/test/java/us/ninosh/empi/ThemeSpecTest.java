package us.ninosh.empi;

import static org.junit.Assert.assertArrayEquals;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotEquals;
import static org.junit.Assert.assertSame;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

public class ThemeSpecTest {
    /** Every shortfall of a test, each named once with its worst figure, so a failing run lists all of them. */
    private final java.util.Map<String, Double> short_ = new java.util.TreeMap<>();

    private void atLeast(String what, double min, double c) {
        if (c < min) short_.merge(what.replaceAll(" over [0-9a-f]{8}", "") + " (min " + min + ")", c, Math::min);
    }

    private void noShortfall() {
        assertTrue(short_.toString(), short_.isEmpty());
    }

    /** Every look the variant paints: one for a static theme, every tab in every weather for Sanzo Wada. */
    private static int[][] looks(ThemeSpec t) {
        int n = t.followsWeather() ? 4 * WadaVol2.SLOTS : 1;
        int[][] all = new int[n][];
        for (int i = 0; i < n; i++) all[i] = t.aurora(i / WadaVol2.SLOTS, i % WadaVol2.SLOTS);
        return all;
    }

    /** The bare ground, and the ground under each light at its peak. */
    private static int[] grounds(ThemeSpec t, int[] look) {
        int[] g = new int[4];
        g[0] = look[0];
        for (int i = 0; i < 3; i++) g[i + 1] = Palette.mix(look[i + 1], look[0], t.alpha[i]) | 0xFF000000;
        return g;
    }

    @Test
    public void inkReadsOnTheCardAndTheGroundOfEveryVariantInEveryWeather() {
        for (ThemeSpec t : ThemeSpec.all()) {
            Palette p = new Palette(t.dark, 1f, true, t);
            String n = t.name + (t.dark ? " dark" : " light");
            for (int[] look : looks(t)) {
                for (int ground : grounds(t, look)) {
                    String at = n + " over " + Integer.toHexString(ground);
                    atLeast(at + " text on card", 7, ThemeSpec.contrast(t.text, t.surface, ground));
                    atLeast(at + " muted on card", 4.5, ThemeSpec.contrast(t.muted, t.surface, ground));
                    atLeast(at + " accent text on card", 4.5, ThemeSpec.contrast(t.accentText, t.surface, ground));
                    atLeast(at + " text on bubble", 7, ThemeSpec.contrast(t.text, t.bubble, ground));
                    atLeast(at + " muted on ground", 4.5, ThemeSpec.contrast(t.muted, ground, ground));
                    atLeast(at + " warn on card", 4.5, ThemeSpec.contrast(p.warn, t.surface, ground));
                    atLeast(at + " bad on card", 4.5, ThemeSpec.contrast(p.bad, t.surface, ground));
                    atLeast(at + " pill off", 4.5, ThemeSpec.contrast(t.pillOffInk, t.pillOff, ground));
                    atLeast(at + " dock text", 4.5, ThemeSpec.contrast(p.dockText, t.dock, ground));
                    atLeast(at + " dock tab", 4.5, ThemeSpec.contrast(t.accentText, t.dock, ground));
                }
            }
        }
        noShortfall();
    }

    @Test
    public void buttonsPillsAndBadgesReadOnTheirOwnFill() {
        for (ThemeSpec t : ThemeSpec.all()) {
            Palette p = new Palette(t.dark, 1f, true, t);
            String n = t.name + (t.dark ? " dark" : " light");
            atLeast(n + " button", 4.5, WadaVol2.contrast(p.accentFg, p.accent));
            atLeast(n + " button end", 4.5, WadaVol2.contrast(p.accentFg, p.accentEnd));
            atLeast(n + " pill on", 4.5, WadaVol2.contrast(t.pillOnInk, t.pillOn));
            atLeast(n + " busy", 4.5, WadaVol2.contrast(t.busyInk, t.busy));
            atLeast(n + " ready", 4.5, WadaVol2.contrast(t.readyInk, t.ready));
            // the context bar is a graphic with the figure beside it, and the spec's own fills are pale: just visibly apart from the track
            atLeast(n + " context bar", 1.9, WadaVol2.contrast(t.ctxStart, t.track));
            atLeast(n + " context bar end", 1.9, WadaVol2.contrast(t.ctxEnd, t.track));
        }
        noShortfall();
    }

    @Test
    public void eachThemeComesInALightAndADarkVariantThatIsReallyLightOrDark() {
        for (int theme = 0; theme < ThemeSpec.THEMES.length; theme++) {
            ThemeSpec light = ThemeSpec.of(theme, false);
            ThemeSpec dark = ThemeSpec.of(theme, true);
            assertFalse(light.dark);
            assertTrue(dark.dark);
            assertEquals(theme, light.theme);
            assertEquals(theme, dark.theme);
            assertTrue(WadaVol2.contrast(light.bg, 0xFF000000) > 15);
            assertTrue(WadaVol2.contrast(dark.bg, 0xFFFFFFFF) > 15);
            assertTrue(light.text != dark.text && light.surface != dark.surface);
        }
        assertSame(ThemeSpec.of(0, false), ThemeSpec.of(-4, false));
        assertSame(ThemeSpec.of(3, true), ThemeSpec.of(9, true));
    }

    @Test
    public void onlySanzoWadaFollowsTheTabAndTheWeather() {
        for (ThemeSpec t : ThemeSpec.all()) {
            int[] a = t.aurora(BottomDock.PANES, WadaVol2.CLEAR);
            int[] b = t.aurora(BottomDock.STATS, WadaVol2.STORM);
            assertEquals(4, a.length);
            if (t.followsWeather()) {
                assertEquals(ThemeSpec.SANZO_WADA, t.theme);
                assertNotEquals(a[0], b[0]);
                assertNotEquals(t.aurora(BottomDock.PANES, WadaVol2.CLEAR)[1], t.aurora(BottomDock.TASKS, WadaVol2.CLEAR)[1]);
            } else {
                assertArrayEquals(a, b);
                assertEquals(t.bg, a[0]);
            }
            for (int[] look : looks(t)) {
                for (int c : look) assertEquals(0xFF000000, c & 0xFF000000);
            }
        }
    }

    @Test
    public void aLightSanzoWadaStaysLightAndItsDarkIsTheWadaVol2Aurora() {
        ThemeSpec light = ThemeSpec.of(ThemeSpec.SANZO_WADA, false);
        for (int[] look : looks(light)) {
            for (int c : look) assertTrue("light stays light: " + Integer.toHexString(c), WadaVol2.contrast(c, 0xFF000000) > 10);
        }
        assertArrayEquals(WadaVol2.look(BottomDock.TASKS, WadaVol2.RAIN), ThemeSpec.of(ThemeSpec.SANZO_WADA, true).aurora(BottomDock.TASKS, WadaVol2.RAIN));
        assertEquals(light.aurora(0, 0)[0], light.aurora(-3, -9)[0]);
        assertEquals(light.aurora(3, WadaVol2.SLOTS - 1)[0], light.aurora(77, 99)[0]);
    }

    @Test
    public void aPaletteTakesItsDarknessFromTheSpecNotFromTheSystem() {
        ThemeSpec dark = ThemeSpec.of(ThemeSpec.STUDIO, true);
        Palette p = new Palette(false, 1f, true, dark);
        assertTrue(p.dark);
        assertTrue(p.glass);
        assertEquals(0, p.page);
        assertEquals(dark.surface, p.surface);
        assertEquals(dark.dockHair, p.dockHair);
        ThemeSpec light = ThemeSpec.of(ThemeSpec.STUDIO, false);
        assertFalse(new Palette(true, 1f, true, light).dark);
    }

    @Test
    public void aTranslucentColourFadesWithoutTurningOpaque() {
        assertEquals(0x80102030, AuroraView.lerp(0x80102030, 0x80102030, 0.5f));
        assertEquals(0x80, AuroraView.lerp(0x00000000, 0xFFFFFFFF, 0.5f) >>> 24);
        assertEquals(0xFF336699, AuroraView.lerp(0xFF336699, 0xFF336699, 0.3f));
    }

    @Test
    public void theModeDecidesLightOrDarkAndSystemFollowsTheNight() {
        assertFalse(Look.dark(Look.MODE_LIGHT, true));
        assertTrue(Look.dark(Look.MODE_DARK, false));
        assertTrue(Look.dark(Look.MODE_SYSTEM, true));
        assertFalse(Look.dark(Look.MODE_SYSTEM, false));
    }
}
