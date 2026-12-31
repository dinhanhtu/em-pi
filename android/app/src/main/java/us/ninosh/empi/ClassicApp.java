package us.ninosh.empi;

import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.os.Build;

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

    /**
     * Turns Classic off the first time a new build runs: the switch is a migration aid, and an update that left it on would keep
     * opening the dashboard over the native screens the update just changed. Builds from before the version was recorded count as a change too.
     */
    static void resetOnUpdate(Activity host) {
        long now;
        try {
            PackageInfo info = host.getPackageManager().getPackageInfo(host.getPackageName(), 0);
            now = Build.VERSION.SDK_INT >= 28 ? info.getLongVersionCode() : info.versionCode;
        } catch (PackageManager.NameNotFoundException e) {
            return; // our own package is always installed
        }
        long seen = Session.prefs(host).getLong(PaneListPrefs.LAST_VERSION_CODE, 0);
        if (seen == now) return;
        Session.prefs(host).edit().putLong(PaneListPrefs.LAST_VERSION_CODE, now).apply();
        set(host, false);
    }

    /** A tap on the app icon, as opposed to a notification, a share or an explicit open of the dashboard. */
    static boolean isLauncherTap(Intent from) {
        return Intent.ACTION_MAIN.equals(from.getAction()) && from.hasCategory(Intent.CATEGORY_LAUNCHER);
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
