package us.ninosh.empi;

import android.content.Context;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewConfiguration;
import android.view.ViewGroup;
import android.widget.FrameLayout;

/**
 * Wraps one list row so a drag to the left slides it away and, once dragged far enough, lets go of it: {@code onCommit}
 * runs and the row stays off screen. A short drag springs back. Taps, the row's buttons and the page's vertical scroll
 * work as before: the row only takes a touch once it is clearly sideways and leftward. A `backdrop` waits behind the
 * row and shows only while it moves.
 */
final class SwipeRow extends FrameLayout {
    /** Far enough to count as a delete: this many dp or this share of the row's width, whichever is more. */
    static final float COMMIT_DP = 96;
    static final float COMMIT_SHARE = 0.35f;
    /** A drag is sideways when it is this many times as long across as it is up or down. */
    static final float SIDEWAYS = 1.5f;

    private final View content;
    private final View backdrop;
    private final Runnable onCommit;
    private final float slop;
    private final float density;
    private float downX;
    private float downY;
    private boolean dragging;

    SwipeRow(Context ctx, View content, View backdrop, Runnable onCommit) {
        super(ctx);
        this.content = content;
        this.backdrop = backdrop;
        this.onCommit = onCommit;
        slop = ViewConfiguration.get(ctx).getScaledTouchSlop();
        density = ctx.getResources().getDisplayMetrics().density;
        backdrop.setVisibility(INVISIBLE);
        addView(backdrop, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        addView(content, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
    }

    /** Whether a drag of `dx` to the right and `dy` down, in px, is a leftward drag past the slop that is mostly sideways. */
    static boolean startsLeftDrag(float dx, float dy, float slop) {
        return dx < -slop && -dx > SIDEWAYS * Math.abs(dy);
    }

    /** Whether letting go after dragging `dx` px (negative is left) on a row `width` px wide deletes it. */
    static boolean commits(float dx, float width, float density) {
        return -dx >= Math.max(COMMIT_DP * density, COMMIT_SHARE * width);
    }

    @Override
    public boolean onInterceptTouchEvent(MotionEvent e) {
        switch (e.getActionMasked()) {
            case MotionEvent.ACTION_DOWN:
                downX = e.getX();
                downY = e.getY();
                dragging = false;
                return false;
            case MotionEvent.ACTION_MOVE:
                if (!dragging && startsLeftDrag(e.getX() - downX, e.getY() - downY, slop)) begin();
                return dragging;
            default:
                return false;
        }
    }

    @Override
    public boolean onTouchEvent(MotionEvent e) {
        switch (e.getActionMasked()) {
            case MotionEvent.ACTION_DOWN:
                // No child took the touch (a note with no tap action): the row watches it itself.
                downX = e.getX();
                downY = e.getY();
                dragging = false;
                return true;
            case MotionEvent.ACTION_MOVE:
                if (!dragging && startsLeftDrag(e.getX() - downX, e.getY() - downY, slop)) begin();
                if (dragging) content.setTranslationX(Math.min(0, e.getX() - downX));
                return true;
            case MotionEvent.ACTION_UP:
                finish(e.getX() - downX, true);
                return true;
            case MotionEvent.ACTION_CANCEL:
                finish(e.getX() - downX, false);
                return true;
            default:
                return true;
        }
    }

    private void begin() {
        dragging = true;
        backdrop.setVisibility(VISIBLE);
        if (getParent() != null) getParent().requestDisallowInterceptTouchEvent(true);
    }

    private void finish(float dx, boolean released) {
        if (!dragging) return;
        dragging = false;
        if (released && commits(dx, getWidth(), density)) {
            content.animate().translationX(-getWidth()).alpha(0f).setDuration(150).withEndAction(onCommit).start();
        } else {
            content.animate().translationX(0f).setDuration(150).withEndAction(() -> backdrop.setVisibility(INVISIBLE)).start();
        }
    }
}
