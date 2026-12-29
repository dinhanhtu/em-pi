package us.ninosh.empi;

import android.content.Context;
import android.graphics.Outline;
import android.graphics.drawable.GradientDrawable;
import android.view.View;
import android.view.ViewGroup;
import android.view.ViewOutlineProvider;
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
        sheen(p, 20, loud);
        edge(p, state, fill, loud);
    }

    /**
     * The light on a dark glass card: a sheen from the top edge and a rim bright at the top left, quieter on a theme's dark
     * variant. A white sheen would vanish on a pale ground, so a light theme's card has a low-alpha shadow under its hairline
     * instead (the outline's own alpha, since the fill is translucent and a full-strength shadow would show through it).
     */
    private void sheen(Palette p, float radiusDp, boolean loud) {
        Context ctx = getContext();
        float r = UiKit.dp(ctx, radiusDp);
        boolean lit = p.glass && (p.theme == null || p.theme.dark);
        float strength = loud ? 0.5f : 1f;
        int rim = Math.max(1, UiKit.dp(ctx, 1));
        setForeground(!lit ? null : p.theme != null ? GlassSheen.soft(r, rim, strength) : new GlassSheen(r, rim, strength));
        boolean raised = p.theme != null && !p.theme.dark;
        setElevation(raised ? UiKit.dp(ctx, 3.5f) : 0f);
        setOutlineProvider(raised ? shadow(r) : ViewOutlineProvider.BACKGROUND);
    }

    private static ViewOutlineProvider shadow(float radius) {
        return new ViewOutlineProvider() {
            @Override
            public void getOutline(View view, Outline outline) {
                outline.setRoundRect(0, 0, view.getWidth(), view.getHeight(), radius);
                outline.setAlpha(0.22f);
            }
        };
    }

    /** A one-line translucent strip with fully rounded ends and no state edge (the system and steward rows under the top bar). */
    Card pill(Palette p) {
        Context ctx = getContext();
        stripe.setVisibility(GONE);
        body.setPadding(UiKit.dp(ctx, 16), UiKit.dp(ctx, 2), UiKit.dp(ctx, 8), UiKit.dp(ctx, 2));
        setBackground(UiKit.shape(ctx, p.surface, p.border, 1, 22));
        sheen(p, 22, false);
        return this;
    }

    /**
     * A pane's card: a green wash at the top that darkens toward the bottom, a lime hairline and a crisp edge in the pane's
     * state colour. `loud` (the pane needs the person) swaps the hairline for a coloured border.
     */
    void pane(Palette p, int state, boolean loud) {
        Context ctx = getContext();
        int fill = p.surface;
        GradientDrawable bg;
        if (p.k > 0) {
            int bottom = p.dark ? Palette.mix(0xFF000000, fill, 0.3f) : fill;
            bg = new GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM, new int[] {p.wash(p.accent, 0.22f), bottom});
        } else {
            bg = new GradientDrawable();
            bg.setColor(fill);
        }
        bg.setCornerRadius(UiKit.dp(ctx, 22));
        int hairline = p.k > 0 ? Palette.mix(p.accent, fill, 0.32f) : p.border;
        bg.setStroke(Math.max(1, UiKit.dp(ctx, loud ? 1.5f : 1)), loud ? Palette.mix(state, fill, 0.85f) : hairline);
        setBackground(bg);
        sheen(p, 22, loud);
        edge(p, state, fill, true);
    }

    private void edge(Palette p, int state, int fill, boolean loud) {
        GradientDrawable bar = new GradientDrawable();
        bar.setColor(loud ? state : Palette.mix(state, fill, p.k));
        bar.setCornerRadius(UiKit.dp(getContext(), 2));
        stripe.setBackground(bar);
        stripe.setVisibility(p.k > 0 ? VISIBLE : GONE);
    }
}
