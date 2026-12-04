package us.ninosh.empi;

/** A tmux pane id such as {@code %12}: the only shape the app lets into a URL it builds. */
final class PaneIds {
    private PaneIds() {}

    static boolean valid(String id) {
        return id != null && id.matches("%\\d{1,9}");
    }
}
