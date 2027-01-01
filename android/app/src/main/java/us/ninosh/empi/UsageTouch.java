package us.ninosh.empi;

import android.app.Activity;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewConfiguration;
import android.view.ViewGroup;
import android.view.ViewParent;
import android.widget.EditText;
import android.widget.TextView;

import java.util.Collections;
import java.util.Set;
import java.util.WeakHashMap;

/** Which control a tap landed on and what to call it in the usage log (the taps and rage taps of {@link Usage}). */
final class UsageTouch {
    private static final UsageLogic.RageTaps RAGE = new UsageLogic.RageTaps();
    // setTag carries data elsewhere in the app, so names live beside the views.
    private static final WeakHashMap<View, String> NAMES = new WeakHashMap<>();
    private static final Set<View> KEYBOARDS = Collections.newSetFromMap(new WeakHashMap<>());
    private static float downX;
    private static float downY;

    private UsageTouch() {}

    /** Gives a control the name the log should show for it, instead of its text. */
    static void named(View v, String label) {
        synchronized (NAMES) {
            NAMES.put(v, label);
        }
    }

    /** A row of keys: pressing one three times is how an arrow is walked, not a tap that did nothing. */
    static void keyboard(View v) {
        synchronized (KEYBOARDS) {
            KEYBOARDS.add(v);
        }
    }

    /** From the activity's dispatchTouchEvent: a lift close to where the finger came down is a tap on whatever clickable was under it. */
    static void touch(Activity a, MotionEvent e) {
        if (!Usage.on()) return;
        int action = e.getActionMasked();
        if (action == MotionEvent.ACTION_DOWN) {
            downX = e.getRawX();
            downY = e.getRawY();
            return;
        }
        if (action != MotionEvent.ACTION_UP) return;
        float slop = ViewConfiguration.get(a).getScaledTouchSlop();
        if (Math.abs(e.getRawX() - downX) > slop || Math.abs(e.getRawY() - downY) > slop) return;
        View v = hit(a.getWindow().getDecorView(), e.getRawX(), e.getRawY());
        if (v == null) return;
        Usage.track("tap", label(v), 0);
        if (RAGE.hit(v, System.currentTimeMillis(), typing(v))) Usage.track("rage", label(v), 0);
    }

    private static View hit(View v, float x, float y) {
        if (v.getVisibility() != View.VISIBLE) return null;
        int[] at = new int[2];
        v.getLocationOnScreen(at);
        if (x < at[0] || x >= at[0] + v.getWidth() || y < at[1] || y >= at[1] + v.getHeight()) return null;
        if (UsageLogic.passiveText(v instanceof EditText, v instanceof TextView && ((TextView) v).isTextSelectable(), v.hasOnClickListeners())) return null;
        if (v instanceof ViewGroup) {
            ViewGroup g = (ViewGroup) v;
            for (int i = g.getChildCount() - 1; i >= 0; i--) {
                View h = hit(g.getChildAt(i), x, y);
                if (h != null) return h;
            }
        }
        return v.isClickable() && v.isEnabled() ? v : null;
    }

    private static String label(View v) {
        String named;
        synchronized (NAMES) {
            named = NAMES.get(v);
        }
        CharSequence desc = v.getContentDescription();
        CharSequence text = v instanceof TextView ? ((TextView) v).getText() : "";
        return UsageLogic.tapLabel(named, desc == null ? "" : desc.toString(), text.toString(), v.getClass().getSimpleName());
    }

    private static boolean typing(View v) {
        synchronized (KEYBOARDS) {
            for (ViewParent p = v.getParent(); ; p = p.getParent()) {
                if (KEYBOARDS.contains(v)) return true;
                if (!(p instanceof View)) return false;
                v = (View) p;
            }
        }
    }
}
