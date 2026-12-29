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
            {0xFF182019, 0xFF8AD99A, 0xFF1AB294, 0xFFBBD268},
            {0xFF1A1F1A, 0xFF91CE9C, 0xFF43A798, 0xFFA4C376},
            {0xFF1C1D19, 0xFFA5BCA0, 0xFF7C9181, 0xFF969B78},
            {0xFF171E1B, 0xFF7FCAB8, 0xFF40919B, 0xFF609E81},
            {0xFF111912, 0xFF5EE388, 0xFF22A676, 0xFFD6DB3E},
            {0xFF141510, 0xFF99C39A, 0xFF437562, 0xFF64765A},
        },
        { // Sessions: cool blue and slate
            {0xFF171C22, 0xFF98C1E4, 0xFF428EC8, 0xFF6BBDCF},
            {0xFF1A1E25, 0xFF9CB6D1, 0xFF5D83AE, 0xFF7CA3B7},
            {0xFF1C1F22, 0xFFABB2BA, 0xFF79838F, 0xFF8C979F},
            {0xFF161C22, 0xFF89B6D7, 0xFF43759F, 0xFF52A0AE},
            {0xFF11151E, 0xFF7DB3F5, 0xFF3266C8, 0xFFB68EED},
            {0xFF131417, 0xFFA5B6C8, 0xFF435875, 0xFF5A6678},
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
