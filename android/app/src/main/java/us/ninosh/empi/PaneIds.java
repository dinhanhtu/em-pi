package us.ninosh.empi;

/** A tmux pane id such as {@code %12} or a rex one such as {@code rx:0c0556}: the only shapes the app lets into a URL it builds. */
final class PaneIds {
    private PaneIds() {}

    static boolean valid(String id) {
        return id != null && id.matches("%\\d{1,9}|rx:[0-9a-f]{6}");
    }
}
