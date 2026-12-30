package us.ninosh.empi;

import java.util.function.Consumer;

/**
 * A command sent from a reply's code block (the web's consoleDraft.ts) waits here until the pane's Console opens and takes it
 * into its input line. Nothing runs from here: the command is read and edited first, then Run is pressed.
 */
final class ConsoleDraft {
    private ConsoleDraft() {}

    private static Consumer<String> target;
    private static String pane;
    private static String command;

    /** The pane page on screen says how to reach its own Console; a reply's Run goes through it. */
    static void target(Consumer<String> open) {
        target = open;
    }

    /** The page that set `open` is gone; a newer page's target stays. */
    static void release(Consumer<String> open) {
        if (target == open) target = null;
    }

    /** Whether a pane page is on screen to receive a command; a reply drawn elsewhere (a doc, a routine's output) offers no Run. */
    static boolean ready() {
        return target != null;
    }

    /** Sends `code` to the open pane's Console; false when no pane page is on screen to receive it. */
    static boolean run(String code) {
        if (target == null) return false;
        target.accept(code);
        return true;
    }

    static void stash(String paneId, String code) {
        pane = paneId;
        command = code;
    }

    /** The stashed command if it was meant for this pane, once: whatever was waiting is cleared either way. */
    static String take(String paneId) {
        String c = paneId != null && paneId.equals(pane) ? command : null;
        pane = null;
        command = null;
        return c;
    }
}
