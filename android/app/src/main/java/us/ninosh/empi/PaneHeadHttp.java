package us.ninosh.empi;

/** A pane's URL on the dashboard, which a pane card and the pane page both build. */
final class PaneHeadHttp {
    private PaneHeadHttp() {}

    /** /api/panes/<id>/<leaf>; ids that the app lets into a URL need no more than the % escaped. */
    static String path(String paneId, String leaf) {
        return "/api/panes/" + paneId.replace("%", "%25") + "/" + leaf;
    }
}
