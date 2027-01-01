package us.ninosh.empi;

/** What a key of the terminal's key pad does to the text of the command box (the keys that edit; the arrows up and down and Enter do not). */
final class ConsolePadLogic {
    private ConsolePadLogic() {}

    /**
     * The text and caret after `key` (a tmux key name of {@link PaneKeysLogic#PAD}) with `start` to `end` selected, or null when the key
     * does not edit the box. Left and Right move the caret, or drop the selection at its near end; BSpace removes the selection or the
     * character before the caret; C-u erases from the line start to the end of the caret or selection.
     */
    static ConsoleFiles.Edit edit(String text, int start, int end, String key) {
        int s = Math.max(0, Math.min(text.length(), Math.min(start, end)));
        int t = Math.max(0, Math.min(text.length(), Math.max(start, end)));
        switch (key) {
            case "Left":
                return new ConsoleFiles.Edit(text, s == t ? before(text, s) : s);
            case "Right":
                return new ConsoleFiles.Edit(text, s == t ? after(text, t) : t);
            case "BSpace": {
                int from = s == t ? before(text, s) : s;
                return new ConsoleFiles.Edit(text.substring(0, from) + text.substring(t), from);
            }
            case "C-u":
                return new ConsoleFiles.Edit(text.substring(t), 0);
            default:
                return null;
        }
    }

    /** Whether Right at this caret asks for the suggestion: nothing is selected and the caret is at the end. */
    static boolean atEnd(String text, int start, int end) {
        return start == end && start >= text.length();
    }

    private static int before(String text, int i) {
        return i == 0 ? 0 : i - Character.charCount(text.codePointBefore(i));
    }

    private static int after(String text, int i) {
        return i >= text.length() ? i : i + Character.charCount(text.codePointAt(i));
    }
}
