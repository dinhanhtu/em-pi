package us.ninosh.empi;

import android.net.Uri;

/** The dashboard page to open: a notification names a pane or a view, and only shapes the app itself knows go into the URL. */
final class DashboardLink {
    static final String EXTRA_VIEW = "view";

    private DashboardLink() {}

    static boolean validView(String view) {
        return "stats".equals(view) || "inbox".equals(view) || "projects".equals(view);
    }

    static String of(String server, String pane, String view) {
        if (PaneIds.valid(pane)) return server + "/#/pane/" + Uri.encode(pane);
        return validView(view) ? server + "/#/" + view : server + "/";
    }
}
