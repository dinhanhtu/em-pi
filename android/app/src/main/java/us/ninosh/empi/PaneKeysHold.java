package us.ninosh.empi;

import android.view.MotionEvent;
import android.view.View;

import java.util.function.Consumer;
import java.util.function.UnaryOperator;

/** A held movement key sending itself like a physical keyboard's (web useKeyHold): a tap is one send on release, holding repeats. */
final class PaneKeysHold implements View.OnTouchListener, Runnable {
    private final String key;
    private final UnaryOperator<String> resolve;
    private final Consumer<String> send;
    private View held;
    private String resolved;
    private boolean repeating;

    PaneKeysHold(String key, UnaryOperator<String> resolve, Consumer<String> send) {
        this.key = key;
        this.resolve = resolve;
        this.send = send;
    }

    @Override
    public boolean onTouch(View v, MotionEvent e) {
        switch (e.getActionMasked()) {
            case MotionEvent.ACTION_DOWN:
                stop();
                held = v;
                resolved = resolve.apply(key);
                v.postDelayed(this, PaneKeysLogic.HOLD_AFTER_MS);
                v.addOnAttachStateChangeListener(new View.OnAttachStateChangeListener() {
                    @Override
                    public void onViewAttachedToWindow(View x) {}

                    @Override
                    public void onViewDetachedFromWindow(View x) {
                        x.removeOnAttachStateChangeListener(this);
                        stop();
                    }
                });
                return true;
            case MotionEvent.ACTION_MOVE:
                // Sliding off the key is not a press of it, as the web's pointerleave.
                if (held != null && (e.getX() < 0 || e.getY() < 0 || e.getX() > v.getWidth() || e.getY() > v.getHeight())) stop();
                return true;
            case MotionEvent.ACTION_UP:
                boolean tap = held != null && !repeating;
                String name = resolved;
                stop();
                if (tap) send.accept(name);
                return true;
            case MotionEvent.ACTION_CANCEL:
                stop();
                return true;
            default:
                return true;
        }
    }

    @Override
    public void run() {
        if (held == null) return;
        repeating = true;
        send.accept(resolved);
        held.postDelayed(this, PaneKeysLogic.HOLD_EVERY_MS);
    }

    private void stop() {
        if (held != null) held.removeCallbacks(this);
        held = null;
        repeating = false;
    }
}
