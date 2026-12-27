package us.ninosh.empi;

/** Where a tap on a notification goes: its pane's page, the native Inbox, or a dashboard page the app has no native screen for. */
final class NoticeTap {
    enum Kind { PANE, INBOX, DASHBOARD, NONE }

    final Kind kind;
    /** The pane id for PANE, the dashboard view for DASHBOARD. */
    final String value;

    private NoticeTap(Kind kind, String value) {
        this.kind = kind;
        this.value = value;
    }

    /** A pane wins over a view; a name the app does not know opens nothing, so the tap only brings the app forward. */
    static NoticeTap of(String pane, String view) {
        if (PaneIds.valid(pane)) return new NoticeTap(Kind.PANE, pane);
        if ("inbox".equals(view)) return new NoticeTap(Kind.INBOX, null);
        if (DashboardLink.validView(view)) return new NoticeTap(Kind.DASHBOARD, view);
        return new NoticeTap(Kind.NONE, null);
    }
}
