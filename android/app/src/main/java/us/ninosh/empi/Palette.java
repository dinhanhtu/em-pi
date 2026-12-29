package us.ninosh.empi;

/**
 * Every colour the native screens use, taken from the web dashboard's palette (web/src/base.css: Sanzo Wada pairs, the
 * dark tone for light surfaces and the pale tone for dark ones) and scaled by the look's tint, the same multiplier the web
 * CSS calls {@code --k}. At tint 0 a card is its plain surface colour: no stripe, no wash.
 * The glass variant (Aurora Glass, as the pi-dash remote draws it) is always dark: its screens are clear over an
 * animated aurora, and cards are translucent, so the lights show through. Colours derived with {@link #mix} read only the
 * RGB of the surface, so they stay opaque tints of the same dark tone.
 * A {@link ThemeSpec} is the same glass look in one of eight variants (four themes, light and dark): every colour comes from
 * the spec, and `dark` is the spec's own, whatever the system's night mode says (the mode preference decides which variant).
 */
final class Palette {
    final boolean dark;
    final boolean glass;
    /** The theme variant in use, or null: Aurora Glass proper (dark) and the three web looks have none. */
    final ThemeSpec theme;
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
    /** Small text on the dock and the quota strip, which sits on the moving lights: muted, but darker on a light theme. */
    final int dockText;
    /** The one-pixel hairline round the frosted dock and quota strip. */
    final int dockHair;
    final int accent;
    final int accentFg;
    final int accentText;
    /** The far end of the accent gradient: lime runs into this teal. */
    final int accentEnd;
    /** The person's own message bubble and its hairline. */
    final int userBubble;
    final int userBubbleBorder;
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
        this(wantDark, tint, glass, null);
    }

    /** `theme` non-null is a theme variant: it implies glass, and is dark or light as the variant is. */
    Palette(boolean wantDark, float tint, boolean glass, ThemeSpec theme) {
        ThemeSpec light = theme;
        this.theme = theme;
        this.glass = glass || light != null;
        boolean darkGlass = glass && light == null;
        this.dark = light != null ? light.dark : wantDark || glass;
        this.k = tint;
        bg = light != null ? light.bg : darkGlass ? 0xFF111314 : dark ? 0xFF090D12 : 0xFFEAF0F2;
        page = this.glass ? 0 : bg;
        // The web's translucent surface, already laid over its background.
        int plain = dark ? 0xFF152426 : 0xFFF7FAF5;
        // A theme's sheet is the frost of its dock and sticky bars: the spec's dock colour laid on the ground, opaque.
        sheet = light != null ? ThemeSpec.over(light.dock, light.bg) : darkGlass ? 0xFF161B1F : plain;
        dockHair = light != null ? light.dockHair : 0x33FFFFFF;
        surface = light != null ? light.surface : darkGlass ? 0x8C141A20 : plain;
        text = light != null ? light.text : darkGlass ? 0xFFF4F7F8 : dark ? 0xFFEDF1F5 : 0xFF12171E;
        muted = light != null ? light.muted : darkGlass ? 0xFFB4BEC3 : dark ? 0xFF9DA8B6 : 0xFF4B5563;
        dockText = light != null ? mix(light.text, muted, 0.4f) : muted;
        accent = light != null ? light.cta : 0xFFAFD472;
        accentFg = light != null ? light.ctaFg : 0xFF0D1A0A;
        accentEnd = light != null ? mix(light.dark ? 0xFFFFFFFF : 0xFF000000, light.cta, light.dark ? 0.12f : 0.18f) : 0xFF62CDBE;
        accentText = light != null ? light.accentText : dark ? 0xFFAFD472 : 0xFF1A7444;
        // Studio's and Morning Dew's dark go easier on the idle green; the others keep the web's.
        boolean darkTheme = light != null && light.dark;
        ok = darkTheme && light.theme == ThemeSpec.STUDIO ? 0xFF86CBA3
            : darkTheme && light.theme == ThemeSpec.MORNING_DEW ? 0xFF80C9A6
            : dark ? 0xFF5FD391 : 0xFF1A7444;
        warn = dark ? 0xFFFFB037 : light != null ? 0xFF774C09 : 0xFF8A5A0F;
        bad = dark ? 0xFFFF7A73 : 0xFFA62C37;
        teal = dark ? 0xFF6DF0E4 : 0xFF1B7C83;
        amber = dark ? 0xFFFFC94D : 0xFF8A5A0F;
        blue = dark ? 0xFFB4C6FF : 0xFF34509B;
        border = light != null ? light.border : darkGlass ? 0x21FFFFFF : mix(accentText, surface, 0.20f);
        userBubble = light != null ? light.bubble : mix(accent, surface, dark ? 0.28f : 0.55f);
        userBubbleBorder = light != null ? light.bubbleBorder : mix(accentText, surface, 0.24f);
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

    /** The hue of a model chip: opus amber, sonnet blue, haiku teal, gpt green, gemini and any other model the accent. */
    int model(String family) {
        switch (family) {
            case "opus": return amber;
            case "sonnet": return blue;
            case "haiku": return teal;
            case "gpt": return ok;
            default: return accentText;
        }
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
