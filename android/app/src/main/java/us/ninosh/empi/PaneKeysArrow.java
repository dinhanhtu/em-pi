package us.ninosh.empi;

import android.app.Activity;
import android.view.MotionEvent;
import android.widget.Button;

import java.util.function.Consumer;

/** The drag key of the row (web ArrowPad, Termius's joystick): dragging on it moves the cursor, one arrow key per step of travel. */
final class PaneKeysArrow {
    private PaneKeysArrow() {}

    static Button create(Activity host, Palette p, Consumer<String> send) {
        Button b = PaneKeysButtons.key(host, p, "\u271b", "Drag to move the cursor");
        float step = UiKit.dp(host, PaneKeysLogic.PAD_STEP_DP);
        float[] from = new float[2];
        boolean[] on = new boolean[1];
        // The row scrolls sideways: without this its scroll would take the drag instead of the cursor moving.
        b.setOnTouchListener((v, e) -> {
            switch (e.getActionMasked()) {
                case MotionEvent.ACTION_DOWN:
                    v.getParent().requestDisallowInterceptTouchEvent(true);
                    from[0] = e.getRawX();
                    from[1] = e.getRawY();
                    on[0] = true;
                    return true;
                case MotionEvent.ACTION_MOVE:
                    if (!on[0]) return true;
                    PaneKeysLogic.Steps s = PaneKeysLogic.padSteps(e.getRawX() - from[0], e.getRawY() - from[1], step);
                    if (s.keys.isEmpty()) return true;
                    from[0] = e.getRawX() - s.rx;
                    from[1] = e.getRawY() - s.ry;
                    for (String k : s.keys) send.accept(k);
                    return true;
                default:
                    on[0] = false;
                    return true;
            }
        });
        return b;
    }
}
