package us.ninosh.empi;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Context;

/**
 * How large the app's type is: one multiplier over every size written at a call site (see {@link UiKit#sp}). It is a
 * choice of four, kept in the app's preferences, on top of the phone's own font size setting.
 */
final class TextSize {
    static final int DEFAULT = 1;
    private static final String KEY = "text-size";
    private static final String[] NAMES = {"Small", "Medium", "Large", "Extra large"};
    private static final float[] SCALES = {1.0f, 1.15f, 1.3f, 1.45f};
    private static float cached = -1f;

    private TextSize() {}

    static int get(Context ctx) {
        return clamp(Session.prefs(ctx).getInt(KEY, DEFAULT));
    }

    static int clamp(int index) {
        return Math.max(0, Math.min(SCALES.length - 1, index));
    }

    static float scaleOf(int index) {
        return SCALES[clamp(index)];
    }

    /** The multiplier in force; read once and kept, as every text view asks for it. */
    static float scale(Context ctx) {
        if (cached < 0) cached = scaleOf(get(ctx));
        return cached;
    }

    static void set(Context ctx, int index) {
        Session.prefs(ctx).edit().putInt(KEY, clamp(index)).apply();
        cached = scaleOf(index);
    }

    /** Asks which size to use; `changed` runs after a different one was picked. */
    static void pick(Activity activity, Runnable changed) {
        new AlertDialog.Builder(activity)
                .setTitle("Text size")
                .setSingleChoiceItems(NAMES, get(activity), (dialog, which) -> {
                    boolean different = which != get(activity);
                    set(activity, which);
                    dialog.dismiss();
                    if (different) changed.run();
                })
                .show();
    }
}
