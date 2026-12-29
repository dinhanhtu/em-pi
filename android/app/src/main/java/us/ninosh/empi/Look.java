package us.ninosh.empi;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Context;
import android.content.res.Configuration;

/**
 * How the app looks. The native screens always show one of the four {@link LightTheme}s, which is what the picker chooses.
 * The web dashboard has its own look (original, moderate, colorful), which only scales the page's tints: it is kept in the
 * app's preferences and read and set by the page through the app bridge, and has no effect on the native screens.
 */
final class Look {
    static final int ORIGINAL = 0;
    static final int MODERATE = 1;
    static final int COLORFUL = 2;
    static final String KEY = "look";
    /** Which {@link LightTheme} the native screens show, 1 to 4 (a stored 0 is the dark Aurora Glass this app no longer has). */
    private static final String VARIANT_KEY = "look-glass-light";
    private static final String[] NAMES = names();

    private Look() {}

    private static String[] names() {
        String[] n = new String[LightTheme.ALL.length];
        for (int i = 0; i < n.length; i++) n[i] = LightTheme.ALL[i].name;
        return n;
    }

    static int get(Context ctx) {
        int look = Session.prefs(ctx).getInt(KEY, COLORFUL);
        return valid(look) ? look : COLORFUL;
    }

    /** Sets the web page's look; the native screens keep their light theme. */
    static void set(Context ctx, int look) {
        if (valid(look)) Session.prefs(ctx).edit().putInt(KEY, look).apply();
    }

    /** The top bar's sun: the next light theme, after the last the first. */
    static void toggleGlass(Context ctx) {
        Session.prefs(ctx).edit().putInt(VARIANT_KEY, selected(ctx) % LightTheme.ALL.length + 1).apply();
    }

    private static int variant(Context ctx) {
        return Math.max(1, Math.min(LightTheme.ALL.length, Session.prefs(ctx).getInt(VARIANT_KEY, 1)));
    }

    /** The picker index of the light theme the native screens show. */
    static int selected(Context ctx) {
        return variant(ctx) - 1;
    }

    static boolean valid(int look) {
        return look >= ORIGINAL && look <= COLORFUL;
    }

    /** The multiplier the web CSS uses as {@code --k}. */
    static float tint(int look) {
        if (look == ORIGINAL) return 0f;
        return look == MODERATE ? 0.5f : 1f;
    }

    /** The palette for the current look and the system's light or dark mode. */
    static Palette palette(Context ctx) {
        boolean dark = (ctx.getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
        return new Palette(dark, 1f, true, LightTheme.of(variant(ctx)));
    }

    /** Asks which look to use; `changed` runs after a different one was picked. */
    static void pick(Activity activity, Runnable changed) {
        new AlertDialog.Builder(activity)
                .setTitle("Look")
                .setNeutralButton("Text size…", (dialog, which) -> TextSize.pick(activity, changed))
                .setSingleChoiceItems(NAMES, selected(activity), (dialog, which) -> {
                    boolean different = which != selected(activity);
                    Session.prefs(activity).edit().putInt(VARIANT_KEY, which + 1).apply();
                    dialog.dismiss();
                    if (different) changed.run();
                })
                .show();
    }
}
