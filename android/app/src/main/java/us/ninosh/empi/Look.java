package us.ninosh.empi;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Context;
import android.content.res.Configuration;

/**
 * How colourful the app is: the choice the web dashboard calls its look (original, moderate, colorful). It is kept in the
 * app's own preferences so the native screens and the page (through the app bridge) show the same one.
 */
final class Look {
    static final int ORIGINAL = 0;
    static final int MODERATE = 1;
    static final int COLORFUL = 2;
    static final String KEY = "look";
    private static final String[] NAMES = {"Original", "Moderate", "Colorful"};

    private Look() {}

    static int get(Context ctx) {
        int look = Session.prefs(ctx).getInt(KEY, COLORFUL);
        return valid(look) ? look : COLORFUL;
    }

    static void set(Context ctx, int look) {
        if (valid(look)) Session.prefs(ctx).edit().putInt(KEY, look).apply();
    }

    static boolean valid(int look) {
        return look >= ORIGINAL && look <= COLORFUL;
    }

    /** The multiplier the web CSS uses as {@code --k}. */
    static float tint(int look) {
        if (look == ORIGINAL) return 0f;
        return look == MODERATE ? 0.5f : 1f;
    }

    static String name(int look) {
        return NAMES[valid(look) ? look : COLORFUL];
    }

    /** The palette for the current look and the system's light or dark mode. */
    static Palette palette(Context ctx) {
        boolean dark = (ctx.getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
        return new Palette(dark, tint(get(ctx)));
    }

    /** Asks which look to use; `changed` runs after a different one was picked. */
    static void pick(Activity activity, Runnable changed) {
        new AlertDialog.Builder(activity)
                .setTitle("Look")
                .setSingleChoiceItems(NAMES, get(activity), (dialog, which) -> {
                    boolean different = which != get(activity);
                    set(activity, which);
                    dialog.dismiss();
                    if (different) changed.run();
                })
                .show();
    }
}
