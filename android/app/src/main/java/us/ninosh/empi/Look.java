package us.ninosh.empi;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Context;
import android.content.res.Configuration;
import android.util.TypedValue;
import android.view.View;
import android.widget.LinearLayout;
import android.widget.RadioButton;
import android.widget.RadioGroup;
import android.widget.ScrollView;
import android.widget.TextView;

/**
 * How the app looks. The native screens show one {@link ThemeSpec} variant: a theme (Morning Dew, Nordic Glacier, Sanzo Wada,
 * Studio) in a mode (light, dark, or the system's night setting). The sun in the top bar flips light and dark for the theme in
 * use. The web dashboard has its own look (original, moderate, colorful), which only scales the page's tints: it is kept in the
 * app's preferences and read and set by the page through the app bridge, and has no effect on the native screens.
 */
final class Look {
    static final int ORIGINAL = 0;
    static final int MODERATE = 1;
    static final int COLORFUL = 2;
    static final String KEY = "look";
    static final int MODE_LIGHT = 0;
    static final int MODE_DARK = 1;
    static final int MODE_SYSTEM = 2;
    private static final String[] MODES = {"Light", "Dark", "System"};
    private static final String[] WEB = {"Original", "Moderate", "Colorful"};
    private static final String THEME_KEY = "look-theme";
    private static final String MODE_KEY = "look-mode";
    /** The key of the earlier light-only picker: its 1 to 4 are the four themes in the same order. */
    private static final String OLD_VARIANT_KEY = "look-glass-light";

    private Look() {}

    static int get(Context ctx) {
        int look = Session.prefs(ctx).getInt(KEY, COLORFUL);
        return valid(look) ? look : COLORFUL;
    }

    /** Sets the web page's look; the native screens keep their theme. */
    static void set(Context ctx, int look) {
        if (valid(look)) Session.prefs(ctx).edit().putInt(KEY, look).apply();
    }

    /** The theme the native screens show, 0 to 3. */
    static int theme(Context ctx) {
        android.content.SharedPreferences s = Session.prefs(ctx);
        int t = s.getInt(THEME_KEY, s.getInt(OLD_VARIANT_KEY, 1) - 1);
        return Math.max(0, Math.min(ThemeSpec.THEMES.length - 1, t));
    }

    /** Light, dark or system; a stored value out of range is the system's. */
    static int mode(Context ctx) {
        int m = Session.prefs(ctx).getInt(MODE_KEY, MODE_SYSTEM);
        return m >= MODE_LIGHT && m <= MODE_SYSTEM ? m : MODE_SYSTEM;
    }

    static boolean validTheme(int theme) {
        return theme >= 0 && theme < ThemeSpec.THEMES.length;
    }

    static boolean validMode(int mode) {
        return mode >= MODE_LIGHT && mode <= MODE_SYSTEM;
    }

    /** Sets the native theme (0 to 3). */
    static void setTheme(Context ctx, int theme) {
        if (validTheme(theme)) Session.prefs(ctx).edit().putInt(THEME_KEY, theme).apply();
    }

    /** Sets the native mode (light, dark or system). */
    static void setMode(Context ctx, int mode) {
        if (validMode(mode)) Session.prefs(ctx).edit().putInt(MODE_KEY, mode).apply();
    }

    /** Whether a mode shows the dark variant, given whether the system is in night mode. */
    static boolean dark(int mode, boolean systemNight) {
        return mode == MODE_DARK || mode == MODE_SYSTEM && systemNight;
    }

    private static boolean systemNight(Context ctx) {
        return (ctx.getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
    }

    static boolean dark(Context ctx) {
        return dark(mode(ctx), systemNight(ctx));
    }

    /** The top bar's sun: the other of light and dark for the theme in use, which then holds whatever the system says. */
    static void toggleMode(Context ctx) {
        Session.prefs(ctx).edit().putInt(MODE_KEY, dark(ctx) ? MODE_LIGHT : MODE_DARK).apply();
    }

    /** Changes when the variant on screen changes (theme and the resolved mode), so a screen knows to look again. */
    static int selected(Context ctx) {
        return theme(ctx) * 2 + (dark(ctx) ? 1 : 0);
    }

    static boolean valid(int look) {
        return look >= ORIGINAL && look <= COLORFUL;
    }

    /** The multiplier the web CSS uses as {@code --k}. */
    static float tint(int look) {
        if (look == ORIGINAL) return 0f;
        return look == MODERATE ? 0.5f : 1f;
    }

    /** The palette for the current theme and mode. */
    static Palette palette(Context ctx) {
        boolean dark = dark(ctx);
        return new Palette(dark, 1f, true, ThemeSpec.of(theme(ctx), dark));
    }

    private interface Chosen {
        void on(int index);
    }

    private static void section(Activity a, LinearLayout into, String title, String[] names, int current, Chosen chosen) {
        TextView head = new TextView(a);
        head.setText(title);
        head.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13);
        head.setAllCaps(true);
        head.setPadding(0, UiKit.dp(a, 12), 0, UiKit.dp(a, 2));
        into.addView(head);
        RadioGroup group = new RadioGroup(a);
        for (int i = 0; i < names.length; i++) {
            RadioButton b = new RadioButton(a);
            b.setId(View.generateViewId());
            b.setText(names[i]);
            b.setMinHeight(UiKit.dp(a, 44));
            group.addView(b);
            if (i == current) group.check(b.getId());
        }
        group.setOnCheckedChangeListener((g, id) -> chosen.on(g.indexOfChild(g.findViewById(id))));
        into.addView(group);
    }

    /** Asks which theme, mode and web tint to use; `changed` runs when the dialog closes if the native look is not the one it opened with. */
    static void pick(Activity activity, Runnable changed) {
        int before = selected(activity);
        LinearLayout col = new LinearLayout(activity);
        col.setOrientation(LinearLayout.VERTICAL);
        int pad = UiKit.dp(activity, 20);
        col.setPadding(pad, 0, pad, 0);
        section(activity, col, "Theme", ThemeSpec.THEMES, theme(activity), i -> Session.prefs(activity).edit().putInt(THEME_KEY, i).apply());
        section(activity, col, "Mode", MODES, mode(activity), i -> Session.prefs(activity).edit().putInt(MODE_KEY, i).apply());
        section(activity, col, "Web page tint", WEB, get(activity), i -> set(activity, i));
        ScrollView scroll = new ScrollView(activity);
        scroll.addView(col);
        new AlertDialog.Builder(activity)
                .setTitle("Look")
                .setView(scroll)
                .setPositiveButton("Done", null)
                .setNeutralButton("Text size…", (dialog, which) -> TextSize.pick(activity, changed))
                .setOnDismissListener(dialog -> {
                    if (selected(activity) != before) changed.run();
                })
                .show();
    }
}
