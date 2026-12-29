package us.ninosh.empi;

import android.app.Activity;
import android.graphics.Typeface;
import android.util.TypedValue;
import android.view.Gravity;
import android.widget.Button;
import android.widget.LinearLayout;

import java.util.function.Consumer;
import java.util.function.UnaryOperator;

/** The buttons of the key row (web .keys button): monospace, 48 by 44dp at least, and never focusable, so a tap leaves the message box its keyboard. */
final class PaneKeysButtons {
    private PaneKeysButtons() {}

    static Button key(Activity host, Palette p, String label, String description) {
        Button b = new Button(host);
        b.setText(label);
        b.setAllCaps(false);
        b.setTypeface(Typeface.MONOSPACE);
        b.setTextSize(TypedValue.COMPLEX_UNIT_SP, UiKit.sp(host, 14));
        b.setGravity(Gravity.CENTER);
        b.setMinWidth(UiKit.dp(host, 48));
        b.setMinimumWidth(UiKit.dp(host, 48));
        b.setMinHeight(PaneMini.dp(host, 44, 38));
        b.setMinimumHeight(PaneMini.dp(host, 44, 38));
        b.setStateListAnimator(null);
        b.setPadding(UiKit.dp(host, 8), 0, UiKit.dp(host, 8), 0);
        b.setFocusable(false);
        b.setFocusableInTouchMode(false);
        if (description != null) b.setContentDescription(description);
        style(host, p, b, false);
        return b;
    }

    /** A pressed key (an armed Ctrl, an open toggle) is filled with the accent, as the web's aria-pressed key. */
    static void style(Activity host, Palette p, Button b, boolean on) {
        style(host, p, b, on, 12);
    }

    /** As above with the corner radius in dp: the Keys toggle sits among pills in the tools row and takes a round one. */
    static void style(Activity host, Palette p, Button b, boolean on, float radiusDp) {
        b.setBackground(on ? UiKit.accentFill(host, p, radiusDp) : UiKit.shape(host, p.surface, p.border, 1, radiusDp));
        b.setTextColor(on ? p.accentFg : p.text);
    }

    /** The 3dp the web leaves between keys. */
    static LinearLayout.LayoutParams gap(Activity host) {
        return UiKit.lp(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT, 0, 0, UiKit.dp(host, 3), 0);
    }

    /**
     * A tap sends `key` once; a movement key held past the delay keeps sending itself. `resolve` names the key with the modifiers armed
     * at the press, so a held Alt-arrow stays one even after the first send disarmed Alt.
     */
    static void press(Button b, String key, UnaryOperator<String> resolve, Consumer<String> send) {
        b.setOnClickListener(v -> send.accept(resolve.apply(key)));
        if (PaneKeysLogic.repeatsOnHold(key)) b.setOnTouchListener(new PaneKeysHold(key, resolve, send));
    }
}
