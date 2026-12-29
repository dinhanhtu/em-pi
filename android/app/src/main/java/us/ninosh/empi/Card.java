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

    Card(Context ctx) {
        super(ctx);
        setOrientation(HORIZONTAL);
        setClipToOutline(true);
        stripe = new View(ctx);
        addView(stripe, new LayoutParams(UiKit.dp(ctx, 4), ViewGroup.LayoutParams.MATCH_PARENT));
        body = UiKit.column(ctx);
        int pad = UiKit.dp(ctx, 14);
        body.setPadding(pad, pad, pad, pad);
        addView(body, new LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
    }

    /** Less padding for a one-line strip. */
    Card tight() {
        body.setPadding(UiKit.dp(getContext(), 12), UiKit.dp(getContext(), 4), UiKit.dp(getContext(), 8), UiKit.dp(getContext(), 4));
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
        bg.setCornerRadius(UiKit.dp(ctx, 16));
        bg.setStroke(UiKit.dp(ctx, loud ? 2 : 1), loud ? state : p.border);
        setBackground(bg);
        stripe.setBackgroundColor(Palette.mix(state, fill, p.k));
        stripe.setVisibility(p.k > 0 && !loud ? VISIBLE : GONE);
    }
}
