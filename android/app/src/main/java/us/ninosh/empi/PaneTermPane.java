package us.ninosh.empi;

import android.app.Activity;
import android.graphics.Typeface;
import android.text.Layout;
import android.util.TypedValue;
import android.view.View;
import android.view.ViewGroup;
import android.widget.FrameLayout;
import android.widget.HorizontalScrollView;
import android.widget.ScrollView;
import android.widget.TextView;

/** The scrolling surface of the terminal screen: the selectable monospace text, its scrollers and the Top and Latest buttons. */
final class PaneTermPane {
    interface Listener {
        /** The text area's width in dp, without its side padding, changed. */
        void onWidth(double widthDp);

        /** A layout pass finished: content or box size may have changed. */
        void onLayout();

        void onScrolled(boolean atBottom);
    }

    static final int GUTTER_DP = 12; // the text's left and right padding
    private static final int EDGE_DP = 48;

    private final Activity host;
    private final FrameLayout term;
    private final ScrollView vertical;
    private final HorizontalScrollView sideways;
    private final TextView tv;
    private final PaneTermJump jump;
    private boolean wrap;
    private double widthDp;

    PaneTermPane(Activity host, Palette p, Listener listener) {
        this.host = host;
        term = new FrameLayout(host);
        vertical = new ScrollView(host);
        sideways = new HorizontalScrollView(host);
        tv = new TextView(host);
        tv.setTypeface(Typeface.MONOSPACE);
        tv.setLineSpacing(0, 1.11f); // the web's 1.3 line height over a monospace face's own 1.17
        tv.setContentDescription("Terminal output");
        tv.setTextIsSelectable(true);
        int v = UiKit.dp(host, 10);
        int h = UiKit.dp(host, GUTTER_DP);
        tv.setPadding(h, v, h, v);
        term.addView(vertical, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        jump = new PaneTermJump(host, p, term, () -> vertical.scrollTo(0, 0), this::scrollToEnd);
        vertical.setOnScrollChangeListener((view, x, y, ox, oy) -> {
            listener.onScrolled(atBottom());
            buttons();
        });
        vertical.addOnLayoutChangeListener((view, l, t, r, b, ol, ot, or, ob) -> {
            double w = (r - l) / host.getResources().getDisplayMetrics().density - 2 * GUTTER_DP;
            if (w != widthDp) {
                widthDp = w;
                listener.onWidth(w);
            }
            listener.onLayout();
        });
        tv.addOnLayoutChangeListener((view, l, t, r, b, ol, ot, or, ob) -> listener.onLayout());
        mount(false);
        colour(p);
    }

    View view() {
        return term;
    }

    double widthDp() {
        return widthDp;
    }

    void relook(Palette p) {
        colour(p);
        jump.relook(p);
    }

    private void colour(Palette p) {
        int bg = PaneTermAnsi.screenBg(p);
        term.setBackgroundColor(bg);
        tv.setTextColor(PaneTermAnsi.screenFg(p.dark));
        tv.setHighlightColor(Palette.mix(p.accent, bg, 0.45f));
    }

    /** Wrapped text fills the width; whole lines sit in a horizontal scroller so a wide screen scrolls sideways. */
    void mount(boolean wrap) {
        this.wrap = wrap;
        vertical.removeAllViews();
        sideways.removeAllViews();
        if (wrap) {
            vertical.addView(tv, new ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        } else {
            sideways.addView(tv, new ViewGroup.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT));
            vertical.addView(sideways, new ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        }
        tv.setHorizontallyScrolling(!wrap);
    }

    void show(CharSequence text, float sizeDp) {
        tv.setTextSize(TypedValue.COMPLEX_UNIT_DIP, sizeDp);
        tv.setText(text, TextView.BufferType.SPANNABLE);
    }

    boolean hasSelection() {
        return tv.hasSelection();
    }

    /** True once the shown text has been laid out, so offsets can be turned into positions. */
    boolean ready() {
        return tv.getLayout() != null && !tv.isLayoutRequested();
    }

    void scrollToEnd() {
        vertical.scrollTo(0, Math.max(0, extent() - vertical.getHeight()));
    }

    /** Centres the character at `offset` in the box, sideways too when lines are not wrapped. */
    void scrollToMatch(int offset) {
        Layout layout = tv.getLayout();
        int line = layout.getLineForOffset(offset);
        int y = (layout.getLineTop(line) + layout.getLineBottom(line)) / 2 + tv.getPaddingTop() - vertical.getHeight() / 2;
        vertical.scrollTo(0, Math.max(0, Math.min(y, extent() - vertical.getHeight())));
        if (!wrap) sideways.scrollTo(Math.max(0, Math.round(layout.getPrimaryHorizontal(offset)) + tv.getPaddingLeft() - sideways.getWidth() / 2), 0);
    }

    void buttons() {
        int edge = UiKit.dp(host, EDGE_DP);
        jump.update(PaneTermSize.atTop(vertical.getScrollY(), edge), atBottom());
    }

    private boolean atBottom() {
        return PaneTermSize.atBottom(vertical.getScrollY(), extent(), vertical.getHeight(), UiKit.dp(host, EDGE_DP));
    }

    private int extent() {
        View child = vertical.getChildAt(0);
        return child == null ? 0 : child.getHeight();
    }
}
