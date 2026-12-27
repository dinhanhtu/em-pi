package us.ninosh.empi;

import android.app.Activity;
import android.graphics.Rect;
import android.os.Build;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.ViewTreeObserver;
import android.view.WindowInsets;
import android.widget.FrameLayout;
import android.widget.LinearLayout;

import java.util.function.Consumer;
import java.util.function.UnaryOperator;

/**
 * The key pad floating over the page (web .key-pad in its zero-height holder): it rests centred just above `anchor`, the empty strip
 * over the quick keys, so it never pushes the screen up. Its grip drags it; it is kept on the screen and where it was left, per pane.
 * It lives in the window's content layer, since a view cannot take touches outside its own parents; it follows the anchor on every
 * frame (the phone keyboard moves it) and is hidden while the anchor is not shown.
 */
final class PaneKeysFloat implements ViewTreeObserver.OnPreDrawListener, View.OnAttachStateChangeListener {
    private final Activity host;
    private final View anchor;
    private final String store;
    private final LinearLayout pad;
    private final FrameLayout layer;
    private final int rest;
    private final float density;
    private int dx;
    private int dy;
    private float grabX;
    private float grabY;
    private ViewTreeObserver watching;

    PaneKeysFloat(Activity host, Palette p, View anchor, String paneId, UnaryOperator<String> resolve, Consumer<String> send) {
        this.host = host;
        this.anchor = anchor;
        store = PaneKeysSpot.KEY + paneId;
        density = host.getResources().getDisplayMetrics().density;
        rest = UiKit.dp(host, 8);
        layer = host.findViewById(android.R.id.content);
        int[] at = PaneKeysSpot.parse(PaneListPrefs.text(host, store, "0,0"));
        dx = Math.round(at[0] * density);
        dy = Math.round(at[1] * density);
        pad = UiKit.column(host);
        pad.setVisibility(View.INVISIBLE);
        pad.addView(grip(p), new LinearLayout.LayoutParams(UiKit.dp(host, 132), UiKit.dp(host, 20)));
        pad.addView(PaneKeysPad.create(host, p, resolve, send));
        UsageTouch.keyboard(pad);
        anchor.addOnAttachStateChangeListener(this);
        if (anchor.isAttachedToWindow()) onViewAttachedToWindow(anchor);
    }

    /** The pad is gone: out of the window, no longer following the anchor. */
    void close() {
        anchor.removeOnAttachStateChangeListener(this);
        onViewDetachedFromWindow(anchor);
    }

    @Override
    public void onViewAttachedToWindow(View v) {
        if (pad.getParent() == null && layer != null) layer.addView(pad, new FrameLayout.LayoutParams(-2, -2, Gravity.TOP | Gravity.START));
        watching = anchor.getViewTreeObserver();
        watching.addOnPreDrawListener(this);
    }

    @Override
    public void onViewDetachedFromWindow(View v) {
        if (watching != null && watching.isAlive()) watching.removeOnPreDrawListener(this);
        watching = null;
        if (pad.getParent() instanceof ViewGroup) ((ViewGroup) pad.getParent()).removeView(pad);
    }

    @Override
    public boolean onPreDraw() {
        place();
        return true;
    }

    private View grip(Palette p) {
        FrameLayout bar = new FrameLayout(host);
        View pill = new View(host);
        pill.setBackground(UiKit.shape(host, p.muted, p.muted, 0, 3));
        pill.setAlpha(0.7f);
        bar.addView(pill, new FrameLayout.LayoutParams(UiKit.dp(host, 44), UiKit.dp(host, 5), Gravity.CENTER));
        bar.setContentDescription("Drag to move the key pad");
        bar.setOnTouchListener((v, e) -> drag(v, e));
        return bar;
    }

    private boolean drag(View v, MotionEvent e) {
        switch (e.getActionMasked()) {
            case MotionEvent.ACTION_DOWN:
                v.getParent().requestDisallowInterceptTouchEvent(true);
                grabX = e.getRawX() - dx;
                grabY = e.getRawY() - dy;
                return true;
            case MotionEvent.ACTION_MOVE: {
                int[] base = base();
                Rect room = room();
                // Judged against where the pad sits now, so it can never be dragged off the screen where it could not be dragged back.
                dx = PaneKeysSpot.clamp(base[0] + Math.round(e.getRawX() - grabX), pad.getWidth(), room.left, room.right) - base[0];
                dy = PaneKeysSpot.clamp(base[1] + Math.round(e.getRawY() - grabY), pad.getHeight(), room.top, room.bottom) - base[1];
                place();
                return true;
            }
            case MotionEvent.ACTION_UP:
            case MotionEvent.ACTION_CANCEL:
                PaneListPrefs.setText(host, store, PaneKeysSpot.pack(Math.round(dx / density), Math.round(dy / density)));
                return true;
            default:
                return true;
        }
    }

    /** Window position of the pad at rest: centred over the anchor, `rest` above its top. */
    private int[] base() {
        int[] a = new int[2];
        anchor.getLocationInWindow(a);
        return new int[] {a[0] + anchor.getWidth() / 2 - pad.getWidth() / 2, a[1] - pad.getHeight() - rest};
    }

    /** The part of the window the system bars and the keyboard leave free, in window coordinates. */
    private Rect room() {
        View top = anchor.getRootView();
        Rect r = new Rect(0, 0, top.getWidth(), top.getHeight());
        WindowInsets in = top.getRootWindowInsets();
        if (in == null) return r;
        if (Build.VERSION.SDK_INT >= 30) {
            android.graphics.Insets bars = in.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.ime() | WindowInsets.Type.displayCutout());
            r.set(bars.left, bars.top, r.right - bars.right, r.bottom - bars.bottom);
        } else {
            r.set(in.getSystemWindowInsetLeft(), in.getSystemWindowInsetTop(), r.right - in.getSystemWindowInsetRight(), r.bottom - in.getSystemWindowInsetBottom());
        }
        return r;
    }

    private void place() {
        boolean on = anchor.isShown() && pad.getWidth() > 0 && layer != null;
        pad.setVisibility(on ? View.VISIBLE : View.INVISIBLE);
        if (!on) return;
        int[] base = base();
        Rect room = room();
        int[] origin = new int[2];
        layer.getLocationInWindow(origin);
        pad.setTranslationX(PaneKeysSpot.clamp(base[0] + dx, pad.getWidth(), room.left, room.right) - origin[0]);
        pad.setTranslationY(PaneKeysSpot.clamp(base[1] + dy, pad.getHeight(), room.top, room.bottom) - origin[1]);
    }
}
