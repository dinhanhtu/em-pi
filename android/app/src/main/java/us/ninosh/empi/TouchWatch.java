package us.ninosh.empi;

import android.view.MotionEvent;

import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;

/** Where on the screen a finger came down, told to whoever asked before the touch reaches its target: a panel that closes on any touch outside it. */
final class TouchWatch {
    interface Down {
        void down(float rawX, float rawY);
    }

    private static final List<Down> LISTENERS = new CopyOnWriteArrayList<>();

    private TouchWatch() {}

    static void add(Down d) {
        if (!LISTENERS.contains(d)) LISTENERS.add(d);
    }

    static void remove(Down d) {
        LISTENERS.remove(d);
    }

    /** From the activity's dispatchTouchEvent; a listener may remove itself. */
    static void dispatch(MotionEvent e) {
        if (e.getActionMasked() != MotionEvent.ACTION_DOWN) return;
        for (Down d : LISTENERS) d.down(e.getRawX(), e.getRawY());
    }
}
