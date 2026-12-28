package us.ninosh.empi;

import android.app.Activity;
import android.content.Intent;

/**
 * The switch between the native screens and the web dashboard in {@link MainActivity} while the migration is unfinished: with
 * it on, a launch or a notification tap opens the dashboard, and Back from there lands on the native Home, which still has
 * the button to turn it off.
 */
final class ClassicApp {
    private ClassicApp() {}

    static boolean on(Activity host) {
        return PaneListPrefs.flag(host, PaneListPrefs.CLASSIC, false);
    }

    static void set(Activity host, boolean on) {
        PaneListPrefs.setFlag(host, PaneListPrefs.CLASSIC, on);
    }

    /** Opens the dashboard on whatever `from` names (a pane or a page), as the notification would have in the native app. */
    static void open(Activity host, Intent from) {
        Intent open = new Intent(host, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        String pane = from.getStringExtra(Notices.EXTRA_PANE);
        String view = from.getStringExtra(DashboardLink.EXTRA_VIEW);
        if (pane != null) open.putExtra(Notices.EXTRA_PANE, pane);
        if (view != null) open.putExtra(DashboardLink.EXTRA_VIEW, view);
        host.startActivity(open);
    }
}
