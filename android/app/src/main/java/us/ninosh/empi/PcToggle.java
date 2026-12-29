package us.ninosh.empi;

import android.app.Activity;
import android.widget.Button;

/** A button that stays filled while its setting is on (web aria-pressed), restyled in place when a poll changes the setting. */
final class PcToggle {
    private PcToggle() {}

    static Button make(Activity host, Palette p, String label, boolean on, java.util.function.Consumer<Button> flip) {
        Button b = UiKit.button(host, p, label, UiKit.PLAIN, v -> flip.accept((Button) v));
        paint(host, p, b, on);
        return b;
    }

    static void paint(Activity host, Palette p, Button b, boolean on) {
        b.setSelected(on);
        b.setBackground(on ? UiKit.accentFill(host, p, 12) : UiKit.shape(host, p.surface, p.border, 1, 12));
        b.setTextColor(on ? p.accentFg : p.text);
    }
}
