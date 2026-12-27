package us.ninosh.empi;

/** What the server accepts as a pane's name (cleanName in mobile/pane-names.ts), checked before asking so the box can say why. */
final class PaneHeadName {
    static final int MAX = 40;
    static final String BAD_NAME = "A name is up to " + MAX + " characters of plain text.";

    private PaneHeadName() {}

    /** The reason `draft` cannot be a name, or null when it can; an empty draft clears the name. */
    static String problem(String draft) {
        String name = draft.trim();
        if (name.length() > MAX) return BAD_NAME;
        for (int i = 0; i < name.length(); i++) {
            char c = name.charAt(i);
            if (c <= 0x1f || c == 0x7f) return BAD_NAME;
        }
        return null;
    }
}
