package us.ninosh.empi;

import android.content.Context;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewConfiguration;
import android.view.ViewGroup;
import android.widget.FrameLayout;

/**
 * Wraps one list row so a drag to the left (or, when a right action is given, to the right) slides it away and, once
 * dragged far enough, lets go of it: that direction's action runs and the row stays off screen. A short drag springs
 * back. Taps, the row's buttons and the page's vertical scroll work as before: the row only takes a touch once it is
 * clearly sideways. Each direction has a backdrop that waits behind the row and shows only while it moves that way.
 */
final class SwipeRow extends FrameLayout {
    /** Far enough to count as a swipe: this many dp or this share of the row's width, whichever is more. */
    static final float COMMIT_DP = 96;
    static final float COMMIT_SHARE = 0.35f;
    /** A drag is sideways when it is this many times as long across as it is up or down. */
    static final float SIDEWAYS = 1.5f;

    private final View content;
    private final View leftBackdrop;
    private final Runnable onLeft;
    private final View rightBackdrop;
    private final Runnable onRight;
    private final float slop;
    private final float density;
    private float downX;
    private float downY;
    /** -1 while the row is dragged left, +1 to the right, 0 when it is not being dragged. */
    private int dragging;

    /** `onRight` and `rightBackdrop` may be null: the row then only goes left. */
    SwipeRow(Context ctx, View content, View leftBackdrop, Runnable onLeft, View rightBackdrop, Runnable onRight) {
        super(ctx);
        this.content = content;
        this.leftBackdrop = leftBackdrop;
        this.onLeft = onLeft;
        this.rightBackdrop = onRight == null ? null : rightBackdrop;
        this.onRight = onRight;
        slop = ViewConfiguration.get(ctx).getScaledTouchSlop();
        density = ctx.getResources().getDisplayMetrics().density;
        leftBackdrop.setVisibility(INVISIBLE);
        addView(leftBackdrop, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        if (this.rightBackdrop != null) {
            this.rightBackdrop.setVisibility(INVISIBLE);
            addView(this.rightBackdrop, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        }
        addView(content, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
    }

    /** The way a drag of `dx` right and `dy` down, in px, is clearly going: -1 left, +1 right (only when allowed), else 0 (a tap, a vertical scroll or a diagonal). */
    static int direction(float dx, float dy, float slop, boolean rightAllowed) {
        if (Math.abs(dx) <= slop || Math.abs(dx) <= SIDEWAYS * Math.abs(dy)) return 0;
        return dx < 0 ? -1 : rightAllowed ? 1 : 0;
    }

    /** Whether letting go after dragging `dx` px on a row `width` px wide, in the direction `dir`, carries the action out. */
    static boolean commits(float dx, int dir, float width, float density) {
        return dir * dx >= Math.max(COMMIT_DP * density, COMMIT_SHARE * width);
    }

    private int starting(MotionEvent e) {
        return direction(e.getX() - downX, e.getY() - downY, slop, onRight != null);
    }

    @Override
    public boolean onInterceptTouchEvent(MotionEvent e) {
        switch (e.getActionMasked()) {
            case MotionEvent.ACTION_DOWN:
                downX = e.getX();
                downY = e.getY();
                dragging = 0;
                return false;
            case MotionEvent.ACTION_MOVE:
                if (dragging == 0) begin(starting(e));
                return dragging != 0;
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
                dragging = 0;
                return true;
            case MotionEvent.ACTION_MOVE:
                if (dragging == 0) begin(starting(e));
                if (dragging != 0) content.setTranslationX(dragging < 0 ? Math.min(0, e.getX() - downX) : Math.max(0, e.getX() - downX));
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

    private void begin(int dir) {
        if (dir == 0) return;
        dragging = dir;
        (dir < 0 ? leftBackdrop : rightBackdrop).setVisibility(VISIBLE);
        if (getParent() != null) getParent().requestDisallowInterceptTouchEvent(true);
    }

    private void finish(float dx, boolean released) {
        int dir = dragging;
        if (dir == 0) return;
        dragging = 0;
        View back = dir < 0 ? leftBackdrop : rightBackdrop;
        if (released && commits(dx, dir, getWidth(), density)) {
            content.animate().translationX(dir * getWidth()).alpha(0f).setDuration(150).withEndAction(dir < 0 ? onLeft : onRight).start();
        } else {
            content.animate().translationX(0f).setDuration(150).withEndAction(() -> back.setVisibility(INVISIBLE)).start();
        }
    }
}
