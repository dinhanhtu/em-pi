package us.ninosh.empi;

import android.content.Context;

/**
 * The list's stored choices, which the web keeps in the page's localStorage (useStoredFlag, useStoredText). The WebView's
 * storage is not readable from native code, so the app keeps its own, under the same names.
 */
final class PaneListPrefs {
    static final String SHOW_ALL = "em-pi.panes.showAll";
    static final String BY_PROJECT = "em-pi.panes.byProject";
    static final String COLLAPSE = "em-pi.panes.collapseReplies";
    /** After a message is sent or a prompt answered in the attention popup, go to the next pane of the list; the web names it the same. */
    static final String NEXT_AFTER_SEND = "pane-next-after-send";
    static final String SWIPE_HINT = "em-pi.panes.swipeHintSeen";
    static final String PANE_SWIPE_HINT = "em-pi.pane.swipeHintSeen";
    static final String BACK_AFTER_SEND = "pane-back-after-send";
    static final String SCREEN_WRAP = "screen-wrap";
    static final String SCREEN_BUMP = "screen-bump";
    static final String PANE_MINI = "pane-mini";
    static final String SYSTEM_OPEN = "em-pi.system.open";
    static final String DESK_OPEN = "steward-desk-open";
    static final String STEWARD_MODEL = "steward-model";
    static final String STEWARD_FOCUS = "steward-focus";
    static final String STEWARD_VOICE = "steward-voice";
    static final String STEWARD_AUTO = "steward-auto";
    /** Read a pane's last message aloud when a pane that needs the person is opened (on until turned off), and each new one while it stays open. */
    static final String READ_OPEN = "pane-read-on-open";
    static final String READ_NEW = "pane-read-new";
    /** Start in the web dashboard instead of the native screens. */
    static final String CLASSIC = "classic-app";
    /** The versionCode that last ran, so {@link ClassicApp#resetOnUpdate} can tell a first run of a new build. */
    static final String LAST_VERSION_CODE = "last-version-code";
    static final String VOICE_NAME = "steward-voice-name";
    static final String RATE = "steward-rate";
    static final String USAGE_OFF = "em-pi.no-usage";

    private PaneListPrefs() {}

    static boolean flag(Context ctx, String key, boolean initial) {
        return Session.prefs(ctx).getBoolean(key, initial);
    }

    static void setFlag(Context ctx, String key, boolean on) {
        Session.prefs(ctx).edit().putBoolean(key, on).apply();
    }

    static String text(Context ctx, String key, String initial) {
        return Session.prefs(ctx).getString(key, initial);
    }

    static void setText(Context ctx, String key, String value) {
        Session.prefs(ctx).edit().putString(key, value).apply();
    }

    /** Whether the cards fold their long replies (the Collapse chip); a card reads it each time it is updated. */
    static boolean collapseReplies(Context ctx) {
        return flag(ctx, COLLAPSE, true);
    }
}
