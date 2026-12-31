package us.ninosh.empi;

import android.content.Context;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewConfiguration;

/** Touches on the steward bubble: a tap clicks it, a drag past the touch slop moves it and the lift of the finger drops it. */
final class BubbleDrag implements View.OnTouchListener {
    interface Moved {
        /** The finger is at this screen point; `dropped` once it lifts after moving. */
        void to(float rawX, float rawY, boolean dropped);
    }

    private final Moved moved;
    private final int slop;
    private float downX;
    private float downY;
    private boolean dragging;

    BubbleDrag(Context ctx, Moved moved) {
        this.moved = moved;
        slop = ViewConfiguration.get(ctx).getScaledTouchSlop();
    }

    @Override
    public boolean onTouch(View v, MotionEvent e) {
        switch (e.getActionMasked()) {
            case MotionEvent.ACTION_DOWN:
                downX = e.getRawX();
                downY = e.getRawY();
                dragging = false;
                return true;
            case MotionEvent.ACTION_MOVE:
                if (!dragging && Math.hypot(e.getRawX() - downX, e.getRawY() - downY) < slop) return true;
                dragging = true;
                moved.to(e.getRawX(), e.getRawY(), false);
                return true;
            case MotionEvent.ACTION_UP:
                if (dragging) moved.to(e.getRawX(), e.getRawY(), true);
                else v.performClick();
                return true;
            default:
                return true;
        }
    }
}
