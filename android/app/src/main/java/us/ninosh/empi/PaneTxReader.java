package us.ninosh.empi;

import android.app.Activity;

import java.util.ArrayList;
import java.util.List;

/**
 * Reads a pane's agent aloud while its transcript is open (web useReadOnOpen.ts): the last message once when a pane that needs
 * the person is opened, and each new one in turn while it stays open, each behind its own switch in the steward's settings. Only
 * a reading this started is stopped on leaving, never an alert or a Speak the person began.
 */
final class PaneTxReader {
    private final Activity host;
    private final Speaker speaker;
    private final Runnable pump = this::pump;
    private final List<String> queue = new ArrayList<>();
    private boolean armed;
    private boolean done;
    private boolean seen;
    private String tail;

    PaneTxReader(Activity host) {
        this.host = host;
        speaker = Speaker.shared(host);
        speaker.listen(pump);
    }

    /** A session starts: `needsYou` is judged now, because a pane that starts needing the person later is the alerts' to announce. */
    void begin(boolean needsYou) {
        stop();
        armed = needsYou && PaneListPrefs.flag(host, PaneListPrefs.READ_OPEN, true);
        done = false;
        seen = false;
        tail = null;
    }

    /** The transcript as drawn; `live` is whether it follows the end. */
    void entries(List<PaneTxEntry> entries, boolean loaded, boolean live) {
        if (!loaded) return;
        if (armed && !done && speaker.can()) {
            done = true;
            speaker.speak(this, ReadNew.lastWords(entries));
        }
        if (!seen) {
            seen = true;
            tail = ReadNew.lastId(entries); // what is there at the start is not new
            return;
        }
        ReadNew.Found found = ReadNew.since(entries, tail);
        tail = found.tail;
        if (!live || !speaker.can() || !PaneListPrefs.flag(host, PaneListPrefs.READ_NEW, false)) return;
        queue.addAll(found.texts);
        pump();
    }

    void stop() {
        queue.clear();
        if (speaker.speaking(this)) speaker.stop();
    }

    void release() {
        stop();
        speaker.unlisten(pump);
    }

    /** Waits behind anything already being read, so a card's Speak is not cut off by a new message. */
    private void pump() {
        if (queue.isEmpty() || speaker.busy()) return;
        speaker.speak(this, queue.remove(0));
    }
}
