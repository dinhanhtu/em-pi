package us.ninosh.empi;

import android.annotation.TargetApi;
import android.app.Activity;
import android.content.Context;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.View;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.Magnifier;
import android.widget.TextView;

/**
 * The magnifier (web/src/ui/Lens.tsx): a round button resting at the left edge at mid-height, clear of the bars, that
 * can be dragged anywhere and opens a borderless pill 96% of the screen wide showing what is under it at 2x or 3x.
 * The pill is dragged anywhere, and a tap puts it away. The pill itself draws nothing: a platform Magnifier window is
 * laid over it, so the lens never magnifies itself, and the view underneath only catches the touches. That window
 * covers anything drawn inside the pill, so the zoom buttons sit outside it. Magnifier needs Android 10, so older
 * phones get no button.
 */
final class LensBubble {
    private static final int DOT_DP = 40;
    private static final int EDGE_DP = 10;
    private static final int HEIGHT_DP = 88;
    private static final float WIDTH = 0.96f;
    private static final int[] ZOOMS = {2, 3};
    private static final int CHIP_W_DP = 56;
    private static final int CHIP_H_DP = 34;
    private static final int CHIPS_PAD_DP = 3;
    private static final int CHIPS_GAP_DP = 8;
    private static final String ZOOM_KEY = "lens-zoom";
    /** The page behind keeps moving (a scrolling list, a streaming reply), and the Magnifier only copies it when asked. */
    private static final long REFRESH_MS = 66;
    private static final String KEY = "lens-pos";
    private static final String DOT_KEY = "lens-dot";
    /** Below the bottom row (composer, dock), which the button must not cover. */
    private static final int BOTTOM_DP = 150;

    private final Activity host;
    private final FrameLayout parent;
    private final View below;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Runnable refresh = this::render;
    private Palette look;
    private int zoom = ZOOMS[0];
    private LinearLayout chips;
    private FrameLayout dot;
    private boolean dotLeft = true;
    private int dotTop = -1;
    /** The finger's x while the button is dragged, else -1. */
    private int dotX = -1;
    private View pill;
    private int pillLeft;
    private int pillTop;
    /** Where the finger took hold of the pill, from its middle; unset (NaN) until the drag has moved. */
    private float grabX = Float.NaN;
    private float grabY;
    private Magnifier magnifier;
    private int magnifierWidth;
    private boolean open;

    /** `parent` is a screen-sized overlay padded by the system bars; the button rests under `below`, the top bar. */
    LensBubble(Activity host, Palette p, FrameLayout parent, View below) {
        this.host = host;
        this.parent = parent;
        this.below = below;
        if (Build.VERSION.SDK_INT < 29) return;
        if (PaneListPrefs.text(host, ZOOM_KEY, "").equals("3")) zoom = 3;
        String rest = PaneListPrefs.text(host, DOT_KEY, "");
        if (rest.matches("[lr]:\\d+")) {
            dotLeft = rest.charAt(0) == 'l';
            dotTop = UiKit.dp(host, Integer.parseInt(rest.substring(2)));
        }
        parent.addOnLayoutChangeListener((v, l, t, r, b, ol, ot, or, ob) -> place());
        relook(p);
    }

    void relook(Palette p) {
        if (Build.VERSION.SDK_INT < 29) return;
        look = p;
        if (dot != null) parent.removeView(dot);
        dot = new FrameLayout(host);
        dot.setBackground(UiKit.ripple(host, p, UiKit.shape(host, p.surface, p.border, 1, DOT_DP / 2f), false, DOT_DP / 2f));
        dot.setElevation(UiKit.dp(host, 4));
        dot.setAlpha(0.85f);
        dot.setContentDescription("Open the magnifier");
        dot.addView(NavGlyph.icon(host, R.drawable.ic_lens, p.muted, 22));
        dot.setOnClickListener(v -> setOpen(true));
        dot.setOnTouchListener(new BubbleDrag(host, this::dotDragged));
        dot.setVisibility(open ? View.GONE : View.VISIBLE);
        parent.addView(dot);
        place();
    }

    private int contentWidth() {
        return parent.getWidth() - parent.getPaddingLeft() - parent.getPaddingRight();
    }

    private int contentHeight() {
        return parent.getHeight() - parent.getPaddingTop() - parent.getPaddingBottom();
    }

    /** Sets a view's size and margins, laying out again only when they changed, since this runs from a layout listener. */
    private static void fit(View v, int width, int height, int gravity, int left, int right, int top) {
        FrameLayout.LayoutParams lp = (FrameLayout.LayoutParams) v.getLayoutParams();
        if (lp != null && lp.width == width && lp.height == height && lp.gravity == gravity && lp.leftMargin == left && lp.rightMargin == right && lp.topMargin == top) return;
        lp = new FrameLayout.LayoutParams(width, height, gravity);
        lp.leftMargin = left;
        lp.rightMargin = right;
        lp.topMargin = top;
        v.setLayoutParams(lp);
    }

    private int pillWidth() {
        return Math.round(contentWidth() * WIDTH);
    }

    /** Where the pill's window can sit: wholly on the screen. */
    private int clampLeft(int left) {
        return Math.max(0, Math.min(left, contentWidth() - pillWidth()));
    }

    /**
     * Where the pill can be dragged to: past the window's own range, until the lens looks at the screen's very edge
     * (the middle of what it shows, half its width at this zoom, from the edge), so the text there can be read.
     */
    private int clampFocusLeft(int left) {
        int past = Math.round(pillWidth() / 2f * (1 - 1f / zoom));
        return Math.max(-past, Math.min(left, contentWidth() - pillWidth() + past));
    }

    private int clampTop(int top) {
        return Math.max(UiKit.dp(host, 8), Math.min(top, contentHeight() - UiKit.dp(host, HEIGHT_DP) - UiKit.dp(host, 8)));
    }

    /** The vertical twin of {@link #clampFocusLeft}: the lens may look at the screen's top and bottom edges. */
    private int clampFocusTop(int top) {
        int h = UiKit.dp(host, HEIGHT_DP);
        int margin = UiKit.dp(host, 8);
        int past = margin + Math.round(h / 2f * (1 - 1f / zoom));
        return Math.max(margin - past, Math.min(top, contentHeight() - h - margin + past));
    }

    /** The place the pill was left at ("left:top" in dp), else the middle of the screen. */
    private void restore() {
        String saved = PaneListPrefs.text(host, KEY, "");
        if (saved.matches("-?\\d+:\\d+")) {
            String[] xy = saved.split(":");
            pillLeft = clampFocusLeft(UiKit.dp(host, Integer.parseInt(xy[0])));
            pillTop = clampFocusTop(UiKit.dp(host, Integer.parseInt(xy[1])));
        } else {
            pillLeft = (contentWidth() - pillWidth()) / 2;
            pillTop = clampFocusTop((contentHeight() - UiKit.dp(host, HEIGHT_DP)) / 2);
        }
    }

    /** Keeps the button under the top bar, above the bottom row, and on the screen if the window got smaller since it was placed. */
    private int clampDot(int top) {
        int bar = below.getVisibility() == View.GONE ? 0 : Math.max(0, below.getBottom() - parent.getPaddingTop());
        int low = bar + UiKit.dp(host, 8);
        return Math.max(low, Math.min(top, Math.max(low, contentHeight() - UiKit.dp(host, BOTTOM_DP))));
    }

    private void dotDragged(float rawX, float rawY, boolean dropped) {
        int[] at = new int[2];
        parent.getLocationOnScreen(at);
        int size = UiKit.dp(host, DOT_DP);
        dotTop = clampDot(Math.round(rawY - at[1] - parent.getPaddingTop() - size / 2f));
        float x = rawX - at[0] - parent.getPaddingLeft();
        dotX = Math.round(x);
        if (dropped) {
            dotLeft = x < contentWidth() / 2f;
            dotX = -1;
            PaneListPrefs.setText(host, DOT_KEY, (dotLeft ? "l:" : "r:") + Math.round(dotTop / host.getResources().getDisplayMetrics().density));
        }
        place();
    }

    private void place() {
        if (dot == null) return;
        int size = UiKit.dp(host, DOT_DP);
        int edge = UiKit.dp(host, EDGE_DP);
        int top = clampDot(dotTop < 0 ? contentHeight() * 9 / 20 : dotTop);
        if (dotX >= 0) fit(dot, size, size, Gravity.TOP | Gravity.START, dotX - size / 2, 0, top);
        else fit(dot, size, size, Gravity.TOP | (dotLeft ? Gravity.START : Gravity.END), dotLeft ? edge : 0, dotLeft ? 0 : edge, top);
        if (pill == null) return;
        fit(pill, pillWidth(), UiKit.dp(host, HEIGHT_DP), Gravity.TOP | Gravity.START, clampLeft(pillLeft), 0, clampTop(pillTop));
        if (chips == null) return;
        int pillH = UiKit.dp(host, HEIGHT_DP);
        int chipsH = UiKit.dp(host, CHIP_H_DP + 2 * CHIPS_PAD_DP);
        int gap = UiKit.dp(host, CHIPS_GAP_DP);
        // Under the pill, or over it when the screen's bottom is in the way.
        int windowTop = clampTop(pillTop);
        int chipsTop = windowTop + pillH + gap + chipsH <= contentHeight() ? windowTop + pillH + gap : windowTop - gap - chipsH;
        int chipsW = UiKit.dp(host, ZOOMS.length * CHIP_W_DP + 2 * CHIPS_PAD_DP);
        fit(chips, chipsW, chipsH, Gravity.TOP | Gravity.START, clampLeft(pillLeft) + pillWidth() / 2 - chipsW / 2, 0, chipsTop);
    }

    /** The 2x / 3x buttons: the chosen one filled with the accent. */
    private LinearLayout zoomChips() {
        LinearLayout row = new LinearLayout(host);
        row.setOrientation(LinearLayout.HORIZONTAL);
        int pad = UiKit.dp(host, CHIPS_PAD_DP);
        row.setPadding(pad, pad, pad, pad);
        row.setBackground(UiKit.shape(host, look.surface, look.border, 1, (CHIP_H_DP + 2 * CHIPS_PAD_DP) / 2f));
        row.setElevation(UiKit.dp(host, 12));
        for (int z : ZOOMS) {
            boolean on = z == zoom;
            TextView chip = UiKit.text(host, z + "×", 14, on ? look.accentFg : look.muted, true);
            chip.setGravity(Gravity.CENTER);
            chip.setBackground(on ? UiKit.accentFill(host, look, CHIP_H_DP / 2f) : null);
            chip.setContentDescription("Magnifier " + z + " times");
            chip.setOnClickListener(v -> setZoom(z));
            row.addView(chip, new LinearLayout.LayoutParams(UiKit.dp(host, CHIP_W_DP), UiKit.dp(host, CHIP_H_DP)));
        }
        return row;
    }

    private void setZoom(int z) {
        if (z == zoom) return;
        zoom = z;
        pillLeft = clampFocusLeft(pillLeft);
        pillTop = clampFocusTop(pillTop);
        PaneListPrefs.setText(host, ZOOM_KEY, String.valueOf(z));
        parent.removeView(chips);
        chips = zoomChips();
        parent.addView(chips, new FrameLayout.LayoutParams(0, 0));
        place();
        // The window holding the lens takes the new zoom on its next copy.
        hideLens();
        handler.post(refresh);
    }

    private void setOpen(boolean on) {
        open = on;
        dot.setVisibility(on ? View.GONE : View.VISIBLE);
        if (on) {
            pill = new LensTouch(host);
            pill.setContentDescription("Magnifier: drag to move it, tap to put it away");
            pill.setOnClickListener(v -> setOpen(false));
            BubbleDrag drag = new BubbleDrag(host, this::dragged);
            pill.setOnTouchListener((v, e) -> {
                if (e.getActionMasked() == android.view.MotionEvent.ACTION_DOWN) grabX = Float.NaN;
                return drag.onTouch(v, e);
            });
            restore();
            parent.addView(pill, new FrameLayout.LayoutParams(0, 0));
            chips = zoomChips();
            parent.addView(chips, new FrameLayout.LayoutParams(0, 0));
            place();
            handler.post(refresh);
        } else {
            handler.removeCallbacks(refresh);
            hideLens();
            parent.removeView(pill);
            parent.removeView(chips);
            pill = null;
            chips = null;
        }
    }

    private void dragged(float rawX, float rawY, boolean dropped) {
        int[] at = new int[2];
        parent.getLocationOnScreen(at);
        float x = rawX - at[0] - parent.getPaddingLeft();
        float y = rawY - at[1] - parent.getPaddingTop();
        if (Float.isNaN(grabX)) {
            grabX = x - (pillLeft + pillWidth() / 2f);
            grabY = y - (pillTop + UiKit.dp(host, HEIGHT_DP) / 2f);
        }
        pillLeft = clampFocusLeft(Math.round(x - grabX - pillWidth() / 2f));
        pillTop = clampFocusTop(Math.round(y - grabY - UiKit.dp(host, HEIGHT_DP) / 2f));
        place();
        float density = host.getResources().getDisplayMetrics().density;
        if (dropped) PaneListPrefs.setText(host, KEY, Math.round(pillLeft / density) + ":" + Math.round(pillTop / density));
    }

    /** Lays the Magnifier window over the pill and copies what is under it again. */
    @TargetApi(29)
    private void render() {
        handler.removeCallbacks(refresh);
        if (!open || pill == null || !pill.isAttachedToWindow() || pill.getWidth() == 0) return;
        if (magnifier != null && magnifierWidth != pill.getWidth()) hideLens();
        if (magnifier == null) {
            int h = pill.getHeight();
            magnifier = new Magnifier.Builder(host.getWindow().getDecorView())
                .setSize(pill.getWidth(), h)
                .setCornerRadius(h / 2f)
                .setInitialZoom(zoom)
                .setElevation(UiKit.dp(host, 10))
                .setOverlay(new LensGlass(host.getResources().getDisplayMetrics().density))
                .build();
            magnifierWidth = pill.getWidth();
        }
        int[] at = new int[2];
        pill.getLocationInWindow(at);
        float cx = at[0] + pill.getWidth() / 2f;
        float cy = at[1] + pill.getHeight() / 2f;
        // Dragged past where the window can go, the window stays on the screen and what it shows keeps moving.
        float sourceX = cx + pillLeft - clampLeft(pillLeft);
        float sourceY = cy + pillTop - clampTop(pillTop);
        magnifier.show(sourceX, sourceY, cx, cy);
        handler.postDelayed(refresh, REFRESH_MS);
    }

    @TargetApi(29)
    private void hideLens() {
        if (magnifier == null) return;
        magnifier.dismiss();
        magnifier = null;
    }

    /** The catcher of the pill's touches; its Magnifier window goes with the app leaving the front and returns with it. */
    private final class LensTouch extends View {
        LensTouch(Context c) {
            super(c);
        }

        @Override
        protected void onWindowVisibilityChanged(int visibility) {
            super.onWindowVisibilityChanged(visibility);
            if (visibility == View.VISIBLE) handler.post(refresh);
            else {
                handler.removeCallbacks(refresh);
                hideLens();
            }
        }
    }
}
