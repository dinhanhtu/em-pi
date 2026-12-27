package us.ninosh.empi;

import java.util.ArrayList;
import java.util.List;

/**
 * The armed Ctrl and Alt of the pane page (web Mods): one tap arms them for the next key, which may be a key of the row or a letter
 * typed in the message box. The row and the box share one holder, so each sees what the other armed.
 */
final class PaneKeysMods {
    private boolean ctrl;
    private boolean alt;
    private final List<Runnable> listeners = new ArrayList<>();

    boolean ctrl() {
        return ctrl;
    }

    boolean alt() {
        return alt;
    }

    boolean any() {
        return ctrl || alt;
    }

    void set(boolean ctrl, boolean alt) {
        if (this.ctrl == ctrl && this.alt == alt) return;
        this.ctrl = ctrl;
        this.alt = alt;
        for (Runnable l : new ArrayList<>(listeners)) l.run();
    }

    void clear() {
        set(false, false);
    }

    /** The key name `key` becomes with what is armed. */
    String apply(String key) {
        return PaneKeysLogic.withMods(key, ctrl, alt);
    }

    /** `l` runs after every change of what is armed. */
    void listen(Runnable l) {
        listeners.add(l);
    }

    void unlisten(Runnable l) {
        listeners.remove(l);
    }
}
