package us.ninosh.empi;

import android.content.Context;

/**
 * The compact pane page (web/src/mini.ts, the `.pane-mini` rules): tighter bars, bubbles, keys and message box so the transcript keeps the
 * room. The web also turns it on by itself for a small desktop window; a phone never does that there, so here it is only the Mini switch
 * in the page's Settings. A page is built compact or not and is rebuilt when the switch is flipped.
 */
final class PaneMini {
    private PaneMini() {}

    static boolean on(Context ctx) {
        return PaneListPrefs.flag(ctx, PaneListPrefs.PANE_MINI, false);
    }

    static void set(Context ctx, boolean on) {
        PaneListPrefs.setFlag(ctx, PaneListPrefs.PANE_MINI, on);
    }

    /** `normal` dp, or `mini` dp on a compact page. */
    static int dp(Context ctx, float normal, float mini) {
        return UiKit.dp(ctx, on(ctx) ? mini : normal);
    }
}
