package us.ninosh.empi;

import android.content.Context;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.text.InputType;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;

/** The small views both native screens are made of, coloured from one {@link Palette}. */
final class UiKit {
    static final int PRIMARY = 0;
    static final int DANGER = 1;
    static final int PLAIN = 2;

    private UiKit() {}

    static int dp(Context ctx, float v) {
        return Math.round(TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, ctx.getResources().getDisplayMetrics()));
    }

    static TextView text(Context ctx, CharSequence s, float sp, int color, boolean bold) {
        TextView t = new TextView(ctx);
        t.setText(s);
        t.setTextSize(TypedValue.COMPLEX_UNIT_SP, sp);
        t.setTextColor(color);
        if (bold) t.setTypeface(Typeface.DEFAULT_BOLD);
        return t;
    }

    static GradientDrawable shape(Context ctx, int fill, int stroke, float strokeDp, float radiusDp) {
        GradientDrawable d = new GradientDrawable();
        d.setColor(fill);
        d.setCornerRadius(dp(ctx, radiusDp));
        if (strokeDp > 0) d.setStroke(Math.max(1, dp(ctx, strokeDp)), stroke);
        return d;
    }

    /** The filled accent of a pressed chip or a primary button: lime into teal as the web's accent pills, plain at tint 0. */
    static GradientDrawable accentFill(Context ctx, Palette p, float radiusDp) {
        if (p.k <= 0) return shape(ctx, p.accent, p.accent, 0, radiusDp);
        GradientDrawable d = new GradientDrawable(GradientDrawable.Orientation.TL_BR, new int[] {p.accent, 0xFF62CDBE});
        d.setCornerRadius(dp(ctx, radiusDp));
        return d;
    }

    /** A card background washed by `hue` into the surface with a hue-tinted hairline; a plain hairline card at tint 0. */
    static GradientDrawable glow(Context ctx, Palette p, int hue, float wash, float radiusDp) {
        if (p.k <= 0) return shape(ctx, p.surface, p.border, 1, radiusDp);
        GradientDrawable d = new GradientDrawable(GradientDrawable.Orientation.TL_BR, new int[] {p.wash(hue, wash), p.surface});
        d.setCornerRadius(dp(ctx, radiusDp));
        d.setStroke(dp(ctx, 1), Palette.mix(hue, p.surface, 0.45f));
        return d;
    }

    /**
     * A pill button at least 40dp tall, as the Panes filter chips and the web's .chip-btn are: a filled accent one, a
     * red-outlined danger one or a plain (surface, hairline) one.
     */
    static Button button(Context ctx, Palette p, String label, int style, View.OnClickListener onClick) {
        Button b = new Button(ctx);
        b.setText(label);
        b.setAllCaps(false);
        b.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);
        b.setTypeface(Typeface.DEFAULT_BOLD);
        // the Button theme also gives the View itself a 48dp by 88dp minimum, so both sets of minimums are set
        b.setMinHeight(dp(ctx, 40));
        b.setMinimumHeight(dp(ctx, 40));
        // a one- or two-glyph label ("+", "VI", an emoji) is a round button, not a wide pill
        boolean glyph = label.codePointCount(0, label.length()) <= 2;
        b.setMinWidth(dp(ctx, glyph ? 40 : 48));
        b.setMinimumWidth(dp(ctx, glyph ? 40 : 48));
        b.setStateListAnimator(null);
        int pad = dp(ctx, glyph ? 4 : 16);
        b.setPadding(pad, 0, pad, 0);
        if (style == PRIMARY) {
            b.setBackground(accentFill(ctx, p, 999));
            b.setTextColor(p.accentFg);
        } else if (style == DANGER) {
            b.setBackground(shape(ctx, p.wash(p.bad, 0.18f), p.bad, 1, 999));
            b.setTextColor(p.bad);
        } else {
            b.setBackground(shape(ctx, p.surface, p.border, 1, 999));
            b.setTextColor(p.text);
        }
        b.setOnClickListener(onClick);
        return b;
    }

    /** A 44dp round button holding one glyph (a back chevron, a close cross); `description` is what a screen reader says. */
    static TextView iconButton(Context ctx, Palette p, String glyph, String description, View.OnClickListener onClick) {
        TextView t = text(ctx, glyph, 24, p.text, true);
        t.setGravity(Gravity.CENTER);
        t.setIncludeFontPadding(false);
        t.setMinWidth(dp(ctx, 44));
        t.setMinHeight(dp(ctx, 44));
        t.setBackground(shape(ctx, p.surface, p.border, 1, 999));
        t.setContentDescription(description);
        t.setClickable(true);
        t.setOnClickListener(onClick);
        return t;
    }

    /** A pill: tinted by its hue as the look allows. `keepHue` keeps the hue's text colour at tint 0 for chips that must stand out. */
    static TextView chip(Context ctx, Palette p, String label, int hue, boolean keepHue) {
        TextView t = text(ctx, label, 12, p.k > 0 || keepHue ? hue : p.muted, true);
        int fill = p.k > 0 ? p.wash(hue, 0.30f) : Palette.mix(p.accentText, p.surface, 0.10f);
        t.setBackground(shape(ctx, fill, fill, 0, 999));
        t.setPadding(dp(ctx, 9), dp(ctx, 3), dp(ctx, 9), dp(ctx, 3));
        return t;
    }

    static EditText field(Context ctx, Palette p, String hint, boolean multiline) {
        EditText e = new EditText(ctx);
        e.setHint(hint);
        e.setHintTextColor(p.muted);
        e.setTextColor(p.text);
        e.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15);
        e.setBackground(shape(ctx, Palette.mix(p.bg, p.surface, p.dark ? 0.55f : 0.0f), p.border, 1, 12));
        e.setPadding(dp(ctx, 12), dp(ctx, 10), dp(ctx, 12), dp(ctx, 10));
        e.setMinHeight(dp(ctx, 44));
        e.setInputType(multiline ? InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_MULTI_LINE | InputType.TYPE_TEXT_FLAG_CAP_SENTENCES : InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_CAP_SENTENCES);
        e.setGravity(Gravity.CENTER_VERTICAL);
        return e;
    }

    /** Buttons side by side, each followed by a gap; a null is left out. */
    static LinearLayout bar(Context ctx, View... buttons) {
        LinearLayout bar = row(ctx);
        for (View b : buttons) if (b != null) bar.addView(b, lp(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT, 0, 0, dp(ctx, 8), 0));
        return bar;
    }

    static LinearLayout row(Context ctx) {
        LinearLayout r = new LinearLayout(ctx);
        r.setOrientation(LinearLayout.HORIZONTAL);
        r.setGravity(Gravity.CENTER_VERTICAL);
        return r;
    }

    static LinearLayout column(Context ctx) {
        LinearLayout c = new LinearLayout(ctx);
        c.setOrientation(LinearLayout.VERTICAL);
        return c;
    }

    static LinearLayout.LayoutParams lp(int w, int h, int left, int top, int right, int bottom) {
        LinearLayout.LayoutParams l = new LinearLayout.LayoutParams(w, h);
        l.setMargins(left, top, right, bottom);
        return l;
    }

    static LinearLayout.LayoutParams wide(Context ctx, float topDp) {
        return lp(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT, 0, dp(ctx, topDp), 0, 0);
    }
}
