package us.ninosh.empi;

import android.content.Context;
import android.graphics.drawable.GradientDrawable;
import android.view.View;
import android.view.ViewGroup;
import android.widget.LinearLayout;

/**
 * A rounded card with its state at the left edge. At tint 0 it is the plain surface: no stripe and no wash; a card that
 * needs the person keeps a coloured border at any tint, as the web's does. {@link #style} can be called again when the
 * state changes, so what was typed into the card survives.
 */
final class Card extends LinearLayout {
    /** Where a card's content goes. */
    final LinearLayout body;
    private final View stripe;
    private final LayoutParams stripeLp;

    Card(Context ctx) {
        super(ctx);
        setOrientation(HORIZONTAL);
        setClipToOutline(true);
        stripe = new View(ctx);
        // a slim rounded bar inset from the card's edge; it stays on a loud card too, so a card does not change width
        stripeLp = new LayoutParams(UiKit.dp(ctx, 4), ViewGroup.LayoutParams.MATCH_PARENT);
        stripeLp.setMargins(UiKit.dp(ctx, 8), UiKit.dp(ctx, 14), 0, UiKit.dp(ctx, 14));
        addView(stripe, stripeLp);
        body = UiKit.column(ctx);
        int pad = UiKit.dp(ctx, 16);
        body.setPadding(pad, pad, pad, pad);
        addView(body, new LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
    }

    /** Less padding for a one-line strip. */
    Card tight() {
        body.setPadding(UiKit.dp(getContext(), 12), UiKit.dp(getContext(), 4), UiKit.dp(getContext(), 8), UiKit.dp(getContext(), 4));
        stripeLp.topMargin = UiKit.dp(getContext(), 8);
        stripeLp.bottomMargin = UiKit.dp(getContext(), 8);
        stripe.setLayoutParams(stripeLp);
        return this;
    }

    /** `state` is the edge and wash hue, `wash` how strongly (before the tint) it colours the card, `loud` a warning border. */
    void style(Palette p, int state, float wash, boolean loud) {
        Context ctx = getContext();
        int fill = p.surface;
        GradientDrawable bg;
        if (p.k > 0 && wash > 0) {
            bg = new GradientDrawable(GradientDrawable.Orientation.TL_BR, new int[] {p.wash(state, wash), fill, fill});
        } else {
            bg = new GradientDrawable();
            bg.setColor(fill);
        }
        bg.setCornerRadius(UiKit.dp(ctx, 20));
        bg.setStroke(Math.max(1, UiKit.dp(ctx, loud ? 1.5f : 1)), loud ? Palette.mix(state, fill, 0.85f) : p.border);
        setBackground(bg);
        GradientDrawable bar = new GradientDrawable();
        bar.setColor(loud ? state : Palette.mix(state, fill, p.k));
        bar.setCornerRadius(UiKit.dp(ctx, 2));
        stripe.setBackground(bar);
        stripe.setVisibility(p.k > 0 ? VISIBLE : GONE);
    }
}
