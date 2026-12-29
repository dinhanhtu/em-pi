package us.ninosh.empi;

import android.app.Activity;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.HorizontalScrollView;
import android.widget.LinearLayout;
import android.widget.TextView;

/** The web's chip buttons and its sideways-scrolling chip rows (.chip-btn, .scroll-row), drawn from the palette. */
final class PaneListChips {
    private PaneListChips() {}

    /** A pill the person taps; a pressed one is filled with the accent like the web's aria-pressed chip. */
    static TextView chip(Activity host, Palette p, CharSequence label, boolean pressed, View.OnClickListener onClick) {
        ThemeSpec l = p.theme;
        TextView t = UiKit.text(host, label, 14, l != null ? (pressed ? l.pillOnInk : l.pillOffInk) : pressed ? p.accentFg : p.text, true);
        t.setGravity(Gravity.CENTER);
        t.setMinHeight(UiKit.dp(host, 40));
        if (l != null) t.setBackground(pressed ? UiKit.shape(host, l.pillOn, l.pillOnBorder != 0 ? l.pillOnBorder : Palette.mix(l.pillOnInk, l.pillOn, 0.25f), 1, 999) : UiKit.shape(host, l.pillOff, l.pillOffBorder, 1, 999));
        else t.setBackground(pressed ? UiKit.shape(host, p.accent, p.accent, 0, 999) : UiKit.shape(host, p.surface, p.border, 1, 999));
        t.setPadding(UiKit.dp(host, 14), 0, UiKit.dp(host, 14), 0);
        t.setOnClickListener(onClick);
        t.setTag(pressed ? Boolean.TRUE : null);
        return t;
    }

    /**
     * Where a chip row must scroll to bring a chip into view, or -1 when it is already fully shown (the web's scrollLeftToShow).
     * `chipLeft` is measured in the row's scrolled content, not on screen.
     */
    static int scrollToShow(int width, int scrollWidth, int scrollLeft, int chipLeft, int chipWidth) {
        if (chipLeft >= scrollLeft && chipLeft + chipWidth <= scrollLeft + width) return -1;
        int centred = chipLeft + chipWidth / 2 - width / 2;
        return Math.max(0, Math.min(centred, scrollWidth - width));
    }

    /** A row that scrolls sideways and is made again only when what it shows changed. */
    static final class Row {
        final HorizontalScrollView view;
        private final LinearLayout content;
        private final Activity host;
        private String signature = "";

        Row(Activity host) {
            this.host = host;
            view = new HorizontalScrollView(host);
            view.setHorizontalScrollBarEnabled(false);
            content = UiKit.row(host);
            view.addView(content, new ViewGroup.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        }

        /** True when `sig` differs from what the row was last made for; the caller then clears and refills it. */
        boolean stale(String sig) {
            if (sig.equals(signature)) return false;
            signature = sig;
            content.removeAllViews();
            return true;
        }

        void add(View chip) {
            if (chip.getParent() instanceof ViewGroup) ((ViewGroup) chip.getParent()).removeView(chip);
            content.addView(chip, UiKit.lp(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT, 0, 0, UiKit.dp(host, 8), 0));
        }

        /** A screen shown again starts its row at the left edge, so the chip picked before leaving would sit out of sight. */
        void showPressed() {
            View.OnLayoutChangeListener once = new View.OnLayoutChangeListener() {
                @Override
                public void onLayoutChange(View v, int l, int t, int r, int b, int ol, int ot, int or, int ob) {
                    view.removeOnLayoutChangeListener(this);
                    for (int i = 0; i < content.getChildCount(); i++) {
                        View c = content.getChildAt(i);
                        if (c.getTag() != Boolean.TRUE) continue;
                        int to = scrollToShow(view.getWidth(), content.getWidth(), view.getScrollX(), c.getLeft(), c.getWidth());
                        if (to >= 0) view.scrollTo(to, 0);
                    }
                }
            };
            view.addOnLayoutChangeListener(once);
            view.requestLayout();
        }
    }
}
