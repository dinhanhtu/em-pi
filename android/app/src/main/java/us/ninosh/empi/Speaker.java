package us.ninosh.empi;

import android.app.Activity;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

/**
 * The one reader of the Panes screen (web speech.ts say/stopSpeaking): a card's Speak button and the steward's reports share it,
 * so only one thing is read at a time and a new reading replaces the last. The host's natural voice reads when it has one and
 * the stored voice is empty or {@link ServerVoice#NAME}; otherwise, and for any piece the host cannot make, the phone's own voice does.
 * Everything here is called on the main thread; the host's voice is read by a worker that checks `session` before each step,
 * so a stop or a newer reading ends it quietly.
 */
final class Speaker {
    static final List<String> RATES = Arrays.asList("1", "1.15", "1.3", "1.5", "1.75", "2");
    static final String DEFAULT_RATE = "1.3";

    private static Speaker shared;

    private final Activity host;
    private final DeviceVoice device;
    private final ServerVoice server = new ServerVoice();
    private final HostReader reader;
    private final ClipPlayer clips;
    private final List<Runnable> listeners = new ArrayList<>();
    private boolean closed;
    private volatile int session;
    private Object owner;
    private boolean speaking;

    /** The reader for `host`; a new activity gets a new one, since the old one's engine goes with it. */
    static Speaker shared(Activity host) {
        if (shared != null && shared.host != host) release();
        if (shared == null) shared = new Speaker(host);
        return shared;
    }

    /** The activity is going away: what is being read is cut and the speech engine let go. */
    static void release() {
        Speaker s = shared;
        shared = null;
        if (s != null) s.shutdown();
    }

    /** Leaving the screen: nothing is read afterwards. */
    static void stopShared() {
        if (shared != null) shared.stop();
    }

    /** The stored speed choice, one of {@link #RATES}. */
    static String rateChoice(Activity host) {
        String r = PaneListPrefs.text(host, PaneListPrefs.RATE, DEFAULT_RATE);
        return RATES.contains(r) ? r : DEFAULT_RATE;
    }

    /** How fast to read, as a multiple of normal speed. */
    static float rate(Activity host) {
        return Float.parseFloat(rateChoice(host));
    }

    private Speaker(Activity host) {
        this.host = host;
        device = new DeviceVoice(host, this::changed);
        clips = new ClipPlayer(host);
        reader = new HostReader(host, server, clips);
        probe();
    }

    /** `r` runs on the main thread whenever what is being read, or what can read, changes. */
    void listen(Runnable r) {
        listeners.add(r);
    }

    void unlisten(Runnable r) {
        listeners.remove(r);
    }

    /** False on a phone with no speech engine and a host with no voice: the Speak buttons stay out of sight. */
    boolean can() {
        return device.ready() || server.ready();
    }

    boolean deviceReady() {
        return device.ready();
    }

    boolean deviceSettled() {
        return device.settled();
    }

    /** The phone's installed voices as JSON [{name, label}], best first. */
    String deviceVoices() {
        return device.voices();
    }

    boolean hostVoice() {
        return server.ready();
    }

    /** Whether anything at all is being read. */
    boolean busy() {
        return speaking;
    }

    /** Whether `by` is the one being read to the person. */
    boolean speaking(Object by) {
        return speaking && owner == by;
    }

    /** Reads `words` (already turned into spoken text) for `by`, replacing what is being read. */
    void speak(Object by, String words) {
        if (closed || words == null || words.isEmpty()) return;
        boolean viaHost = server.ready() && hostChosen();
        if (!viaHost && !device.ready()) return;
        probe();
        cut();
        int mine = ++session;
        owner = by;
        speaking = true;
        if (viaHost) reader.read(words, rate(host), () -> session == mine, piece -> device.sayBlocking(piece, () -> session == mine), () -> finish(mine));
        else device.read(words, () -> finish(mine));
        changed();
    }

    void stop() {
        if (closed) return;
        cut();
        if (speaking) {
            speaking = false;
            owner = null;
            changed();
        }
    }

    private void shutdown() {
        stop();
        closed = true;
        device.shutdown();
        listeners.clear();
    }

    /** The host's voice reads unless the user picked one of the phone's. */
    private boolean hostChosen() {
        String v = PaneListPrefs.text(host, PaneListPrefs.VOICE_NAME, "");
        return v.isEmpty() || v.equals(ServerVoice.NAME);
    }

    private void probe() {
        if (server.claimProbe()) Bg.run(host, () -> server.probe(host), (ok, e) -> changed());
    }

    private void changed() {
        for (Runnable r : new ArrayList<>(listeners)) r.run();
    }

    /** Ends what is being read and releases anything waiting on it; the reading's own `finish` then finds the session changed. */
    private void cut() {
        session++;
        clips.cut();
        device.stop();
    }

    private void finish(int mine) {
        if (session != mine || !speaking) return;
        speaking = false;
        owner = null;
        changed();
    }
}
