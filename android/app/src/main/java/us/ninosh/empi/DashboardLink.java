package us.ninosh.empi;

import android.net.Uri;

/** The dashboard page to open: a notification names a pane or a view, and only shapes the app itself knows go into the URL. */
final class DashboardLink {
    static final String EXTRA_VIEW = "view";

    private DashboardLink() {}

    static boolean validView(String view) {
        if ("stats".equals(view) || "inbox".equals(view) || "projects".equals(view) || "tasks".equals(view) || "alerts".equals(view) || "devices".equals(view) || "sessions".equals(view) || "monitor".equals(view) || "pc".equals(view) || "console".equals(view)) return true;
        return place(view) != null;
    }

    /** A pane's Console, Git or Explorer page, named "console/<pane id>", or a session's page, "session/<id>"; null for anything else. */
    private static String[] place(String view) {
        if (view == null) return null;
        int cut = view.indexOf('/');
        if (cut < 0) return null;
        String page = view.substring(0, cut);
        String id = view.substring(cut + 1);
        boolean known = "console".equals(page) || "git".equals(page) || "explorer".equals(page);
        if (known && PaneIds.valid(id)) return new String[] {page, id};
        return "session".equals(page) && id.matches("[A-Za-z0-9][A-Za-z0-9._-]{0,119}") ? new String[] {page, id} : null;
    }

    static String of(String server, String pane, String view) {
        if (PaneIds.valid(pane)) return server + "/#/pane/" + Uri.encode(pane);
        String[] at = place(view);
        if (at != null) return server + "/#/" + at[0] + "/" + Uri.encode(at[1]);
        return validView(view) ? server + "/#/" + view : server + "/";
    }
}
