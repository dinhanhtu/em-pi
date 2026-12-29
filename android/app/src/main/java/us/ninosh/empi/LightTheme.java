package us.ninosh.empi;

/**
 * The four light variants of Aurora Glass: a pale ground, three pastel lights drifting over it, frosted white cards and dark
 * ink. Each one is a fixed palette (its colours are its identity), and the weather only washes it: {@link #look} mixes the
 * ground and the three lights toward a tint for the weather slot, so a rainy hour is cooler and greyer and a clear one
 * warmer, while text, cards and buttons keep the colours that were checked for contrast.
 *
 * <p>{@link #look} returns the same {base, light1, light2, light3} the dark {@link WadaVol2#look} does, so the
 * {@link AuroraView} paints either.
 */
final class LightTheme {
    final String name;
    final int bg;
    final int[] blobs;
    /** Peak opacity of the three lights; the pastels need more than the white of the dark look to show on a pale ground. */
    final float[] alpha;
    /** The frosted card fill, translucent so the lights show through, and its hairline. */
    final int surface;
    final int border;
    /** The person's own message bubble and its hairline. */
    final int bubble;
    final int bubbleBorder;
    final int text;
    final int muted;
    /** The accent as text and as the open dock tab: dark enough for 4.5:1 on the ground. */
    final int accentText;
    /** The primary button and its label. */
    final int cta;
    final int ctaFg;

    private LightTheme(String name, int bg, int[] blobs, int surface, int border, int bubble, int bubbleBorder, int text, int muted,
                       int accentText, int cta, int ctaFg) {
        this.name = name;
        this.bg = bg;
        this.blobs = blobs;
        this.alpha = new float[] {0.60f, 0.50f, 0.52f};
        this.surface = surface;
        this.border = border;
        this.bubble = bubble;
        this.bubbleBorder = bubbleBorder;
        this.text = text;
        this.muted = muted;
        this.accentText = accentText;
        this.cta = cta;
        this.ctaFg = ctaFg;
    }

    static final LightTheme[] ALL = {
        // mint and emerald
        new LightTheme("Morning Dew", 0xFFF5F9F7, new int[] {0xFFCBEFDF, 0xFFE4F5CE, 0xFFD6EEF8},
            0xD6FFFFFF, 0xFFD5E4DC, 0xFFE2F4EA, 0xFFC4E4D3, 0xFF11211B, 0xFF44594F, 0xFF0D4F36, 0xFF157A57, 0xFFFFFFFF),
        // daylight frost
        new LightTheme("Nordic Glacier", 0xFFF4F7FB, new int[] {0xFFCFE5FF, 0xFFD5F5F3, 0xFFE5E2FF},
            0xE0FFFFFF, 0xFFDCE5F0, 0xFFE6F0FF, 0xFFC9DDFD, 0xFF0F172A, 0xFF435269, 0xFF164EC2, 0xFF1D63ED, 0xFFFFFFFF),
        // washi, matcha and terracotta, after Sanzo Wada
        new LightTheme("Spring Breeze", 0xFFFAF8F3, new int[] {0xFFE0EDD4, 0xFFFBE6D8, 0xFFE3EFEA},
            0xDBFFFDF9, 0xFFE6DFD1, 0xFFEDF3E4, 0xFFD5E2C4, 0xFF1D201B, 0xFF5C5D54, 0xFF28421B, 0xFF2E5A36, 0xFFFAF8F3),
        // high-contrast telemetry; the button is a shade darker than the teal of the sketch so its white label reads
        new LightTheme("Pearl Studio", 0xFFF7F8FA, new int[] {0xFFD7F3EE, 0xFFFEF0D5, 0xFFE6EAFA},
            0xEBFFFFFF, 0xFFE2E6ED, 0xFFE8F6F4, 0xFFC7E8E3, 0xFF14171F, 0xFF525A6D, 0xFF0F5E56, 0xFF0B7A70, 0xFFFFFFFF),
    };

    /** Weather slots in {@link WadaVol2} order: clear, partly, cloudy, rain, storm, fog or night. */
    private static final int[] TINT = {0xFFFFE08A, 0xFFCFE0F2, 0xFFBFC6CF, 0xFFA5BFDA, 0xFFB0ACCF, 0xFFB3BBD2};
    private static final float[] BASE_MIX = {0.10f, 0.12f, 0.16f, 0.18f, 0.20f, 0.20f};
    private static final float[] BLOB_MIX = {0.35f, 0.40f, 0.48f, 0.50f, 0.52f, 0.52f};

    /** The theme for a stored variant: 0 is the dark Aurora Glass, so none; 1 to 4 the light ones, out-of-range clamped. */
    static LightTheme of(int variant) {
        return variant <= 0 ? null : ALL[Math.min(ALL.length, variant) - 1];
    }

    /** {base, light1, light2, light3} for a weather slot (clamped), the theme's colours washed toward the weather. */
    int[] look(int slot) {
        int s = Math.max(0, Math.min(WadaVol2.SLOTS - 1, slot));
        return new int[] {
            Palette.mix(TINT[s], bg, BASE_MIX[s]) | 0xFF000000,
            Palette.mix(TINT[s], blobs[0], BLOB_MIX[s]) | 0xFF000000,
            Palette.mix(TINT[s], blobs[1], BLOB_MIX[s]) | 0xFF000000,
            Palette.mix(TINT[s], blobs[2], BLOB_MIX[s]) | 0xFF000000,
        };
    }
}
