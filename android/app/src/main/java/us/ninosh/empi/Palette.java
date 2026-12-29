package us.ninosh.empi;

/**
 * Every colour the native screens use, taken from the web dashboard's palette (web/src/base.css: Sanzo Wada pairs, the
 * dark tone for light surfaces and the pale tone for dark ones) and scaled by the look's tint, the same multiplier the web
 * CSS calls {@code --k}. At tint 0 a card is its plain surface colour: no stripe, no wash.
 * The glass variant (Aurora Glass, as the pi-dash remote draws it) is always dark: its screens are clear over an
 * animated aurora, and cards are translucent, so the lights show through. Colours derived with {@link #mix} read only the
 * RGB of the surface, so they stay opaque tints of the same dark tone.
 */
final class Palette {
    final boolean dark;
    final boolean glass;
    final float k;

    final int bg;
    /** What a screen paints as its own background: nothing over the aurora, else the page colour. */
    final int page;
    /** A surface that must hide what scrolls under it (a sticky bar, a viewer), where `surface` may be glass. */
    final int sheet;
    final int surface;
    final int border;
    final int text;
    final int muted;
    final int accent;
    final int accentFg;
    final int accentText;
    /** The far end of the accent gradient: lime runs into this teal. */
    final int accentEnd = 0xFF62CDBE;
    final int ok;
    final int warn;
    final int bad;
    final int teal;
    final int amber;
    final int blue;

    Palette(boolean dark, float tint) {
        this(dark, tint, false);
    }

    Palette(boolean wantDark, float tint, boolean glass) {
        this.glass = glass;
        this.dark = wantDark || glass;
        this.k = tint;
        bg = glass ? 0xFF111314 : dark ? 0xFF090D12 : 0xFFEAF0F2;
        page = glass ? 0 : bg;
        // The web's translucent surface, already laid over its background.
        int plain = dark ? 0xFF152426 : 0xFFF7FAF5;
        sheet = glass ? 0xFF161B1F : plain;
        surface = glass ? 0x8C141A20 : plain;
        text = glass ? 0xFFF4F7F8 : dark ? 0xFFEDF1F5 : 0xFF12171E;
        muted = glass ? 0xFFB4BEC3 : dark ? 0xFF9DA8B6 : 0xFF4B5563;
        accent = 0xFFAFD472;
        accentFg = 0xFF0D1A0A;
        accentText = dark ? 0xFFAFD472 : 0xFF1A7444;
        ok = dark ? 0xFF5FD391 : 0xFF1A7444;
        warn = dark ? 0xFFFFB037 : 0xFF8A5A0F;
        bad = dark ? 0xFFFF7A73 : 0xFFA62C37;
        teal = dark ? 0xFF6DF0E4 : 0xFF1B7C83;
        amber = dark ? 0xFFFFC94D : 0xFF8A5A0F;
        blue = dark ? 0xFFB4C6FF : 0xFF34509B;
        border = glass ? 0x21FFFFFF : mix(accentText, surface, 0.20f);
    }

    /** `top` laid over `base` with the given opacity; the result keeps `base`'s own alpha, so a glass surface stays glass. */
    static int mix(int top, int base, float amount) {
        float a = Math.max(0f, Math.min(1f, amount));
        return (base & 0xFF000000) | channel(top, base, a, 16) | channel(top, base, a, 8) | channel(top, base, a, 0);
    }

    private static int channel(int top, int base, float a, int shift) {
        int c = Math.round(((top >> shift) & 0xFF) * a + ((base >> shift) & 0xFF) * (1 - a));
        return c << shift;
    }

    /** A wash of `hue` on the card surface, as strong as `strength` times the tint. */
    int wash(int hue, float strength) {
        return mix(hue, surface, strength * k);
    }

    /** The hue of an agent's chip, as in the web's paneColor.css: claude amber, agy blue, the rest the accent. */
    int agent(String agent) {
        if ("claude".equals(agent)) return amber;
        if ("agy".equals(agent)) return blue;
        return accentText;
    }

    /** The status dot's traffic light, as in the web's paneColor.css: green idle, amber waiting on you, red busy. */
    int dot(String status) {
        if ("attention".equals(status)) return warn;
        return "idle".equals(status) ? ok : bad;
    }

    /** A pane's state colour: attention warns, idle is ok, working is teal; red is kept for errors. */
    int state(String status) {
        if ("attention".equals(status)) return warn;
        if ("idle".equals(status)) return ok;
        if ("working".equals(status)) return teal;
        return bad;
    }
}
