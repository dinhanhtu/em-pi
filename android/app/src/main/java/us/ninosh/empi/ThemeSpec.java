package us.ninosh.empi;

/**
 * The native themes as pure data: four themes (Morning Dew, Nordic Glacier, Sanzo Wada, Studio), each in a light and a dark
 * variant, so eight specs. A spec is the whole palette of one variant: the ground, the three drifting lights and their
 * opacity, the frosted card and its hairline, the person's bubble, ink, pills, the primary button, the busy and ready badges,
 * the context bar and the dock. Colours written with {@link #o} are opaque; an eight-digit literal carries its own alpha
 * (a frosted fill or a hairline over the lights).
 *
 * <p>Only Sanzo Wada follows the weather and the open tab: its aurora is {@link WadaVol2}'s four tabs by six weather slots
 * (dark), or pastel counterparts washed toward the weather (light). The other three are static: the same ground and lights
 * on every tab and in every weather.
 *
 * <p>A few spec tokens are a shade darker (the busy inks, Pearl's button, Spring Breeze's muted ink) or lighter (Evening Washi's
 * muted ink) than the first draft, so the contrast test holds in every weather; ThemeSpecTest is the reference.
 *
 * <p>{@link #aurora} returns {base, light1, light2, light3}, the shape {@link AuroraView#setTheme} takes.
 */
final class ThemeSpec {
    static final int MORNING_DEW = 0;
    static final int NORDIC_GLACIER = 1;
    static final int SANZO_WADA = 2;
    static final int STUDIO = 3;

    /** The picker's theme names, indexed by theme. */
    static final String[] THEMES = {"Morning Dew", "Nordic Glacier", "Sanzo Wada", "Studio"};

    /** This variant's own name: Spring Breeze is Sanzo Wada's light, Evening Washi its dark, and so on. */
    final String name;
    final int theme;
    final boolean dark;
    final int bg;
    final int[] blobs;
    /** Peak opacity of the three lights. */
    final float[] alpha;
    /** The frosted card fill, translucent so the lights show through, and its hairline. */
    final int surface;
    final int border;
    /** The person's own message bubble and its hairline. */
    final int bubble;
    final int bubbleBorder;
    final int text;
    final int muted;
    /** The accent as text and as the open dock tab. */
    final int accentText;
    /** The primary button (Send, Latest) and its label: the only solid accent on a screen. */
    final int cta;
    final int ctaFg;
    /** A filter or project pill that is on: a tint of the theme with its ink and a hairline (0: none). */
    final int pillOn;
    final int pillOnInk;
    final int pillOnBorder;
    /** A pill that is off, or a secondary button: frosted, with its hairline and ink. */
    final int pillOff;
    final int pillOffBorder;
    final int pillOffInk;
    /** The busy and ready badges: a fill and the ink on it. */
    final int busy;
    final int busyInk;
    final int ready;
    final int readyInk;
    /** The context bar: its fill runs from `ctxStart` to `ctxEnd` over `track`. */
    final int ctxStart;
    final int ctxEnd;
    final int track;
    /** The frosted dock and quota strip, and their hairline. */
    final int dock;
    final int dockHair;
    /** Light lights per dock tab (Sanzo Wada light only), else null. */
    private final int[][] tabBlobs;

    private ThemeSpec(String name, int theme, boolean dark, int bg, int[] blobs, float[] alpha, int[] card, int[] ink, int[] pill,
                      int[] button, int[] badge, int[] ctx, int[] dock, int[][] tabBlobs) {
        this.name = name;
        this.theme = theme;
        this.dark = dark;
        this.bg = bg;
        this.blobs = blobs;
        this.alpha = alpha;
        this.surface = card[0];
        this.border = card[1];
        this.bubble = card[2];
        this.bubbleBorder = card[3];
        this.text = ink[0];
        this.muted = ink[1];
        this.accentText = dock[2];
        this.cta = button[0];
        this.ctaFg = button[1];
        this.pillOn = pill[0];
        this.pillOnInk = pill[1];
        this.pillOnBorder = pill[2];
        this.pillOff = button[2];
        this.pillOffBorder = button[3];
        this.pillOffInk = button[4];
        this.busy = badge[0];
        this.busyInk = badge[1];
        this.ready = badge[2];
        this.readyInk = badge[3];
        this.ctxStart = ctx[0];
        this.ctxEnd = ctx[1];
        this.track = ctx[2];
        this.dock = dock[0];
        this.dockHair = dock[1];
        this.tabBlobs = tabBlobs;
    }

    /** An opaque colour from its RGB. */
    private static int o(int rgb) {
        return 0xFF000000 | rgb;
    }

    private static int[] a(int... v) {
        return v;
    }

    /** Index: theme * 2 + (dark ? 1 : 0). */
    private static final ThemeSpec[] ALL = {
        // ---- Morning Dew: mint and emerald
        new ThemeSpec("Morning Dew", MORNING_DEW, false, o(0xF5F9F7), a(o(0xCBEFDF), o(0xE4F5CE), o(0xD6EEF8)), new float[] {0.32f, 0.28f, 0.30f},
            a(0xD6FFFFFF, o(0xD5E4DC), o(0xE2F4EA), o(0xC4E4D3)), a(o(0x11211B), o(0x4E665C)),
            a(o(0xD3F3E2), o(0x0D4F36), 0),
            a(o(0x157A57), o(0xFFFFFF), 0xBFFFFFFF, o(0xD5E4DC), o(0x1E332B)),
            a(o(0xFDE8E5), o(0xB63322), o(0xDCFCE7), o(0x15803D)),
            a(o(0x0EA5A4), o(0x0EA5A4), o(0xDCEAE4)),
            a(0xE0FFFFFF, o(0xD5E4DC), o(0x0D4F36)), null),
        new ThemeSpec("Morning Dew", MORNING_DEW, true, o(0x0A1412), a(o(0x1F6E58), o(0x2D7D6E), o(0x225A78)), new float[] {0.40f, 0.28f, 0.30f},
            a(0x9E101E1B, 0x29CBEFDF, o(0x142B25), o(0x265346)), a(o(0xEAF6F1), o(0x9AB7AC)),
            a(o(0x18382F), o(0x7CE8BF), 0x387CE8BF),
            a(o(0x4FD1A5), o(0x06241B), 0x8A13221E, o(0x29423B), o(0xCFE3DB)),
            a(o(0x331B1C), o(0xFF8F85), o(0x143025), o(0x6EE7B7)),
            a(o(0x2DD4BF), o(0x2DD4BF), o(0x1B312C)),
            a(0xD60C1815, 0x24CBEFDF, o(0x7CE8BF)), null),
        // ---- Nordic Glacier: daylight frost
        new ThemeSpec("Nordic Glacier", NORDIC_GLACIER, false, o(0xF4F7FB), a(o(0xCFE5FF), o(0xD5F5F3), o(0xE5E2FF)), new float[] {0.28f, 0.26f, 0.28f},
            a(0xE0FFFFFF, o(0xDCE5F0), o(0xE6F0FF), o(0xC9DDFD)), a(o(0x0F172A), o(0x52627A)),
            a(o(0xDCEBFF), o(0x164EC2), 0),
            a(o(0x1D63ED), o(0xFFFFFF), o(0xF8FAFC), o(0xDCE5F0), o(0x1E293B)),
            a(o(0xFEE2E2), o(0xB91C1C), o(0xE0F2FE), o(0x0369A1)),
            a(o(0x2563EB), o(0x06B6D4), o(0xE2E8F0)),
            a(0xE0FFFFFF, o(0xDCE5F0), o(0x164EC2)), null),
        new ThemeSpec("Nordic Glacier", NORDIC_GLACIER, true, o(0x0C111B), a(o(0x2B4C86), o(0x7A5A44), o(0x4E3F82)), new float[] {0.38f, 0.24f, 0.28f},
            a(0xA6151B2B, 0x29E6E4F0, o(0x1B2438), o(0x37435F)), a(o(0xF2F3F8), o(0xA3AEC4)),
            a(o(0x1D2A48), o(0x9CC4FA), 0x389CC4FA),
            a(o(0x6EA8F7), o(0x07172E), 0x8A151B2A, o(0x343E57), o(0xDAE0EE)),
            a(o(0x331921), o(0xFF8FA3), o(0x122B3B), o(0x7DD3FC)),
            a(o(0x6EA8F7), o(0x8AB8F0), o(0x202A3E)),
            a(0xD60E1220, 0x24E6E4F0, o(0x9CC4FA)), null),
        // ---- Sanzo Wada: washi, matcha and terracotta. Spring Breeze (light) / Evening Washi (dark); follows tab and weather.
        new ThemeSpec("Spring Breeze", SANZO_WADA, false, o(0xFAF8F3), a(o(0xC6E3A6), o(0xFAC8AA), o(0xB9E3D5)), new float[] {0.50f, 0.46f, 0.42f},
            a(0xDBFFFDF9, o(0xE6DFD1), o(0xEDF3E4), o(0xD5E2C4)), a(o(0x1D201B), o(0x5A5B52)),
            a(o(0xDCEAC9), o(0x28421B), 0),
            a(o(0x2E5A36), o(0xFAF8F3), o(0xF4F0E6), o(0xE2DACB), o(0x2B2E28)),
            a(o(0xFADCD6), o(0xA8301F), o(0xE2EFE8), o(0x236347)),
            a(o(0x2A9D8F), o(0x2A9D8F), o(0xE8E2D5)),
            a(0xE0FFFDF9, o(0xE6DFD1), o(0x28421B)),
            new int[][] {
                {o(0xC6E3A6), o(0xFAC8AA), o(0xB9E3D5)},
                {o(0xB4D6F2), o(0xB9E2E8), o(0xC9D0F2)},
                {o(0xF6DA94), o(0xFAC5AE), o(0xDDE3A8)},
                {o(0xDCC2EE), o(0xF5C2D4), o(0xC9C0EE)},
            }),
        new ThemeSpec("Evening Washi", SANZO_WADA, true, o(0x131410), a(o(0x3B5232), o(0x6E4836), o(0x2F5049)), new float[] {0.36f, 0.25f, 0.26f},
            a(0xA61C1E18, 0x29E6DFD1, o(0x262D20), o(0x414D36)), a(o(0xF4F1E8), o(0xDDDACB)),
            a(o(0x283620), o(0xBDD99A), 0x38BDD99A),
            a(o(0xA8CC7A), o(0x172410), 0x8A1E201A, o(0x3B3E33), o(0xDCD9CD)),
            a(o(0x38201B), o(0xF29A85), o(0x1A3027), o(0x8CD4B2)),
            a(o(0x4AB8A8), o(0x4AB8A8), o(0x282C23)),
            a(0xD6151712, 0x24E6DFD1, o(0xBDD99A)), null),
        // ---- Studio: high-contrast telemetry. Pearl (light) / Obsidian (dark).
        new ThemeSpec("Pearl", STUDIO, false, o(0xF7F8FA), a(o(0xD7F3EE), o(0xFEF0D5), o(0xE6EAFA)), new float[] {0.25f, 0.22f, 0.24f},
            a(0xEBFFFFFF, o(0xE2E6ED), o(0xE8F6F4), o(0xC7E8E3)), a(o(0x14171F), o(0x5A6275)),
            a(o(0xCCFBF1), o(0x0F5E56), 0),
            a(o(0x0B7A70), o(0xFFFFFF), o(0xFFFFFF), o(0xDFE3EB), o(0x1F2430)),
            a(o(0xFFE4E6), o(0xBE123C), o(0xECFCCB), o(0x3F6212)),
            a(o(0x0D9488), o(0x0D9488), o(0xE4E8EF)),
            a(0xE0FFFFFF, o(0xE2E6ED), o(0x0F5E56)), null),
        new ThemeSpec("Obsidian", STUDIO, true, o(0x0D1015), a(o(0x1A5876), o(0x5E4B2B), o(0x3A3A7A)), new float[] {0.32f, 0.22f, 0.26f},
            a(0xB0141820, 0x24E2E6ED, o(0x14262F), o(0x244556)), a(o(0xF2F5F8), o(0x9DA7B8)),
            a(o(0x142B36), o(0x67E3F2), 0x3867E3F2),
            a(o(0x2BC4E4), o(0x041F2C), 0x8A171B24, o(0x2C3340), o(0xD2D8E4)),
            a(o(0x331720), o(0xFB7185), o(0x222B1C), o(0xCDE7B0)),
            a(o(0x2BC4E4), o(0x2BC4E4), o(0x202733)),
            a(0xD90F1218, 0x24E2E6ED, o(0x67E3F2)), null),
    };

    /** Weather slots in {@link WadaVol2} order: clear, partly, cloudy, rain, storm, fog or night. */
    private static final int[] TINT = {0xFFFFE9A8, 0xFFD6E8F7, 0xFFD3DCEB, 0xFFB9D3EA, 0xFFC9C2E6, 0xFFCDD6E4};
    private static final float[] BASE_MIX = {0.06f, 0.06f, 0.07f, 0.08f, 0.08f, 0.08f};
    private static final float[] BLOB_MIX = {0.10f, 0.12f, 0.14f, 0.16f, 0.16f, 0.16f};

    /** The spec of a theme (clamped to the four) in its light or dark variant. */
    static ThemeSpec of(int theme, boolean dark) {
        return ALL[Math.max(0, Math.min(THEMES.length - 1, theme)) * 2 + (dark ? 1 : 0)];
    }

    static ThemeSpec[] all() {
        return ALL.clone();
    }

    /** Whether the open tab and the weather change the aurora. */
    boolean followsWeather() {
        return theme == SANZO_WADA;
    }

    /** {base, light1, light2, light3} for the open dock tab (0 to 3) and a weather slot (0 to 5); both clamped. */
    int[] aurora(int tab, int slot) {
        if (!followsWeather()) return new int[] {bg, blobs[0], blobs[1], blobs[2]};
        int t = Math.max(0, Math.min(3, tab));
        if (dark) return WadaVol2.look(t, slot);
        int s = Math.max(0, Math.min(WadaVol2.SLOTS - 1, slot));
        int[] lights = tabBlobs[t];
        return new int[] {
            Palette.mix(TINT[s], bg, BASE_MIX[s]) | 0xFF000000,
            Palette.mix(TINT[s], lights[0], BLOB_MIX[s]) | 0xFF000000,
            Palette.mix(TINT[s], lights[1], BLOB_MIX[s]) | 0xFF000000,
            Palette.mix(TINT[s], lights[2], BLOB_MIX[s]) | 0xFF000000,
        };
    }

    /** `top` (maybe translucent) laid over the opaque `under`. */
    static int over(int top, int under) {
        return Palette.mix(top, under, (top >>> 24) / 255f) | 0xFF000000;
    }

    /** WCAG contrast of `fg` over `bg`, each laid over `under` first when translucent. */
    static double contrast(int fg, int bg, int under) {
        int b = over(bg, under);
        return WadaVol2.contrast(over(fg, b), b);
    }
}
