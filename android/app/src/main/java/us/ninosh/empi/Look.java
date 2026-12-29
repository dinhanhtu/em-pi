package us.ninosh.empi;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Context;
import android.content.res.Configuration;

/**
 * How colourful the app is: the choice the web dashboard calls its look (original, moderate, colorful). It is kept in the
 * app's own preferences so the native screens and the page (through the app bridge) show the same one.
 * Aurora Glass is a fourth, native-only choice (the page has no such look): while it is on, the native screens use it and
 * the stored web look is left as it was; picking one of the three, from here or from the page, turns it off.
 */
final class Look {
    static final int ORIGINAL = 0;
    static final int MODERATE = 1;
    static final int COLORFUL = 2;
    static final String KEY = "look";
    /** The index Aurora Glass has in the picker, after the web's three. */
    static final int AURORA = 3;
    private static final String GLASS_KEY = "look-glass";
    private static final String[] NAMES = {"Original", "Moderate", "Colorful", "Aurora Glass"};

    private Look() {}

    static int get(Context ctx) {
        int look = Session.prefs(ctx).getInt(KEY, COLORFUL);
        return valid(look) ? look : COLORFUL;
    }

    static void set(Context ctx, int look) {
        if (valid(look)) Session.prefs(ctx).edit().putInt(KEY, look).putBoolean(GLASS_KEY, false).apply();
    }

    static boolean glass(Context ctx) {
        return Session.prefs(ctx).getBoolean(GLASS_KEY, true);
    }

    /** The top bar's sun: Aurora Glass off to the stored web look, or on again. */
    static void toggleGlass(Context ctx) {
        if (glass(ctx)) set(ctx, get(ctx));
        else Session.prefs(ctx).edit().putBoolean(GLASS_KEY, true).apply();
    }

    /** The picker index the native screens are showing: the web look, or {@link #AURORA}. */
    static int selected(Context ctx) {
        return glass(ctx) ? AURORA : get(ctx);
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
        boolean glass = glass(ctx);
        return new Palette(dark, glass ? 1f : tint(get(ctx)), glass);
    }

    /** Asks which look to use; `changed` runs after a different one was picked. */
    static void pick(Activity activity, Runnable changed) {
        new AlertDialog.Builder(activity)
                .setTitle("Look")
                .setNeutralButton("Text size…", (dialog, which) -> TextSize.pick(activity, changed))
                .setSingleChoiceItems(NAMES, selected(activity), (dialog, which) -> {
                    boolean different = which != selected(activity);
                    if (which == AURORA) Session.prefs(activity).edit().putBoolean(GLASS_KEY, true).apply();
                    else set(activity, which);
                    dialog.dismiss();
                    if (different) changed.run();
                })
                .show();
    }
}
