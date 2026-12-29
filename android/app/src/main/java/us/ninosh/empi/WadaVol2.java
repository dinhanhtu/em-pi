package us.ninosh.empi;

/**
 * The colours of Aurora Glass, one family per bottom tab and six variations of each for the weather. The combinations are
 * taken in spirit from Sanzo Wada's "A Dictionary of Color Combinations, Volume 2" (Haishoku Soukan B-hen): a dark ground and
 * three lights that sit well together, picked by hand here rather than copied swatch for swatch. Panes is green, Sessions
 * cool blue and slate, Tasks amber and mustard, Stats plum, violet and rose.
 *
 * <p>A {@link #look} is {base, accent, glow2, glow3}: `base` is the ink behind the aurora, `accent` the first light and the
 * colour of the open dock tab, the other two the neighbouring lights. Every accent clears 4.5:1 against its own base, so the
 * accent can be used as text on the glass.
 */
final class WadaVol2 {
    /** Weather slots; {@link WeatherTheme#slotFor} picks one. */
    static final int CLEAR = 0;
    static final int PARTLY = 1;
    static final int CLOUDY = 2;
    static final int RAIN = 3;
    static final int STORM = 4;
    /** Fog, or any weather at night: the darkest ground. */
    static final int FOG_NIGHT = 5;
    static final int SLOTS = 6;

    static final int BASE = 0;
    static final int ACCENT = 1;
    static final int GLOW2 = 2;
    static final int GLOW3 = 3;

    // [tab: Panes, Sessions, Tasks, Stats][slot][base, accent, glow2, glow3]
    private static final int[][][] LOOKS = {
        { // Panes: fresh greens
            {0xFF0F1B16, 0xFF7EE0A2, 0xFF00B49B, 0xFFB5D86A},
            {0xFF111A17, 0xFF86D4A4, 0xFF2FA8A0, 0xFF9CC77A},
            {0xFF131716, 0xFF9DBFA9, 0xFF6F8F86, 0xFF8C9A7C},
            {0xFF0E1818, 0xFF72CFC4, 0xFF2B8FA3, 0xFF4F9E86},
            {0xFF08130F, 0xFF4DEB8E, 0xFF0AA67A, 0xFFD4E23A},
            {0xFF0B0F0D, 0xFF8FC7A2, 0xFF2F6F63, 0xFF54705A},
        },
        { // Sessions: cool blue and slate
            {0xFF0E1620, 0xFF8EC5F5, 0xFF2D8CD6, 0xFF5BC0DE},
            {0xFF111823, 0xFF93B8E0, 0xFF4C7FB8, 0xFF6FA3C2},
            {0xFF141A20, 0xFFA3B4C6, 0xFF6B7F96, 0xFF8196A8},
            {0xFF0D1620, 0xFF7DB8E6, 0xFF2F6FA8, 0xFF3FA0B8},
            {0xFF080F1C, 0xFF5FA8FF, 0xFF1C5FD6, 0xFFB08CFF},
            {0xFF0A0E14, 0xFF9DB9D6, 0xFF2F4F78, 0xFF485F7C},
        },
        { // Tasks: warm amber and mustard
            {0xFF1A150C, 0xFFF2C75B, 0xFFE09A2B, 0xFFD2B04C},
            {0xFF1B170F, 0xFFE0C06A, 0xFFC48A3A, 0xFFB5A05A},
            {0xFF1A1814, 0xFFC9B58A, 0xFF8F7F5E, 0xFFA3926A},
            {0xFF171510, 0xFFD6B25E, 0xFFA8793A, 0xFF8E8A55},
            {0xFF140E06, 0xFFFFB02E, 0xFFE0661F, 0xFFFFD84A},
            {0xFF0F0D09, 0xFFC8A869, 0xFF7A5A2B, 0xFF6F6240},
        },
        { // Stats: plum, violet and rose
            {0xFF1A111C, 0xFFE0A6F0, 0xFFB44FCF, 0xFFF0709F},
            {0xFF1A131D, 0xFFCFA3DE, 0xFF9654B0, 0xFFD97B9E},
            {0xFF1B1620, 0xFFBBA8C6, 0xFF846B94, 0xFF9C7A8C},
            {0xFF151220, 0xFFB69BE8, 0xFF6A4FB8, 0xFF8A6AA8},
            {0xFF12081C, 0xFFE095FF, 0xFF8B2DE0, 0xFFFF4F8B},
            {0xFF0E0A12, 0xFFCBA6D9, 0xFF5A3A78, 0xFF7C4A66},
        },
    };

    private WadaVol2() {}

    /** {base, accent, glow2, glow3} for a dock tab (a BottomDock constant) and a weather slot; out-of-range values are clamped. */
    static int[] look(int tab, int slot) {
        return LOOKS[Math.max(0, Math.min(LOOKS.length - 1, tab))][Math.max(0, Math.min(SLOTS - 1, slot))];
    }

    /** The colour of the open dock tab and of its accents. */
    static int accent(int tab, int slot) {
        return look(tab, slot)[ACCENT];
    }

    /** WCAG contrast ratio of two opaque colours, 1 to 21. */
    static double contrast(int a, int b) {
        double la = luminance(a);
        double lb = luminance(b);
        return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
    }

    private static double luminance(int c) {
        return 0.2126 * linear((c >> 16) & 0xFF) + 0.7152 * linear((c >> 8) & 0xFF) + 0.0722 * linear(c & 0xFF);
    }

    private static double linear(int v) {
        double s = v / 255.0;
        return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    }
}
