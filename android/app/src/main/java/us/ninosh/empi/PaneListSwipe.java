package us.ninosh.empi;

import android.content.Context;
import android.graphics.Rect;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import android.widget.EditText;
import android.widget.HorizontalScrollView;
import android.widget.LinearLayout;

import java.util.List;
import java.util.function.IntConsumer;

/**
 * A sideways swipe over the list moves along the project chips (the web's swipeProject.ts and useProjectSwipe.ts). The layout
 * only watches the touches it passes on, so taps, buttons and the page's vertical scroll work as before.
 */
final class PaneListSwipe extends LinearLayout {
    /** Far enough, mostly sideways, quick, and not from the screen's edge (where Android's own back gesture lives); in dp. */
    static final float MIN_DP = 90;
    static final long MAX_MS = 700;
    static final float EDGE_DP = 28;

    private final IntConsumer onStep;
    private final float density;
    private float downX;
    private float downY;
    private long downAt;
    private boolean tracking;

    PaneListSwipe(Context ctx, IntConsumer onStep) {
        super(ctx);
        setOrientation(VERTICAL);
        this.onStep = onStep;
        density = ctx.getResources().getDisplayMetrics().density;
    }

    /** +1 for a swipe to the left (the next project), -1 for one to the right, 0 for anything else, a vertical scroll above all. */
    static int swipeStep(float dx, float dy, long ms, float startX, float width) {
        if (ms > MAX_MS || Math.abs(dx) < MIN_DP || Math.abs(dx) < 2 * Math.abs(dy)) return 0;
        if (startX < EDGE_DP || startX > width - EDGE_DP) return 0;
        return dx < 0 ? 1 : -1;
    }

    /** Returned by {@link #stepProject} at either end, or when the current project is not among the chips. */
    static final int STAY = -2;

    /**
     * The chip a swipe lands on, as an index into `keys`; -1 is All projects, which sits before the first chip, so the swipe
     * walks the row the way it reads. {@link #STAY} at either end: no wrapping, a swipe past the last chip must not jump back.
     */
    static int stepProject(List<String> keys, String current, int step) {
        int at = current == null ? -1 : keys.indexOf(current);
        if (current != null && at < 0) return STAY;
        int to = at + step;
        return to < -1 || to >= keys.size() ? STAY : to;
    }

    /**
     * Watches every touch from dispatch, not from the intercept hook: that hook is skipped for a press nothing under it handles,
     * and the page's ScrollView steals a drag as soon as it drifts a little vertically. A mostly sideways drag tells the scroller
     * to let go, so a finger that wobbles up or down still swipes.
     */
    @Override
    public boolean dispatchTouchEvent(MotionEvent e) {
        int step = 0;
        switch (e.getActionMasked()) {
            case MotionEvent.ACTION_DOWN:
                downX = e.getRawX();
                downY = e.getRawY();
                downAt = e.getEventTime();
                // Text being typed or selected, and a row that scrolls sideways itself, own their drags.
                tracking = !ownsDrags(this, (int) e.getRawX(), (int) e.getRawY());
                break;
            case MotionEvent.ACTION_MOVE:
                if (tracking && sideways((e.getRawX() - downX) / density, (e.getRawY() - downY) / density) && getParent() != null) {
                    getParent().requestDisallowInterceptTouchEvent(true);
                }
                break;
            case MotionEvent.ACTION_POINTER_DOWN:
            case MotionEvent.ACTION_CANCEL:
                tracking = false;
                break;
            case MotionEvent.ACTION_UP:
                if (tracking) {
                    float width = getResources().getDisplayMetrics().widthPixels / density;
                    step = swipeStep((e.getRawX() - downX) / density, (e.getRawY() - downY) / density, e.getEventTime() - downAt, downX / density, width);
                }
                tracking = false;
                break;
            default:
                break;
        }
        boolean handled = super.dispatchTouchEvent(e);
        if (step != 0) onStep.accept(step);
        return handled;
    }

    /** A press nothing under it handles still has to reach this view, or its drag never arrives. */
    @Override
    public boolean onTouchEvent(MotionEvent e) {
        return tracking || super.onTouchEvent(e);
    }

    /** Moving more along the row than up or down, past a couple of dp: taken before the scroller's own slop (8 dp) can claim it. */
    static boolean sideways(float dx, float dy) {
        return Math.abs(dx) > 2 && Math.abs(dx) > Math.abs(dy);
    }

    /** Whether the view under the point, or one above it, takes a sideways drag for its own. */
    private static boolean ownsDrags(View root, int x, int y) {
        View v = root;
        boolean own = false;
        while (v instanceof ViewGroup) {
            ViewGroup g = (ViewGroup) v;
            View hit = null;
            Rect r = new Rect();
            for (int i = g.getChildCount() - 1; i >= 0 && hit == null; i--) {
                View c = g.getChildAt(i);
                if (c.getVisibility() == VISIBLE && c.getGlobalVisibleRect(r) && r.contains(x, y)) hit = c;
            }
            if (hit == null) break;
            own |= hit instanceof EditText || hit instanceof HorizontalScrollView;
            v = hit;
        }
        return own || v instanceof EditText;
    }
}
