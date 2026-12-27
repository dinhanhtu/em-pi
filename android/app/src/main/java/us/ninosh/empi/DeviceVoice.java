package us.ninosh.empi;

import android.app.Activity;

import org.json.JSONException;
import org.json.JSONObject;

import java.util.List;
import java.util.Locale;
import java.util.concurrent.CountDownLatch;
import java.util.function.BooleanSupplier;

/** The phone's own voice for the {@link Speaker}: the engine, its voices, and what to do when an utterance ends. Main thread, except {@link #sayBlocking}. */
final class DeviceVoice {
    private final Activity host;
    private final Speech speech;
    private boolean ready;
    private boolean settled;
    private String voices = "[]";
    private int ids;
    private String endId; // the utterance whose end settles what is waiting
    private Runnable onEnd;

    /** `changed` runs on the main thread once the engine is up. */
    DeviceVoice(Activity host, Runnable changed) {
        this.host = host;
        speech = new Speech(host, event -> host.runOnUiThread(() -> event(event)));
        Bg.run(host, () -> "ready".equals(speech.awaitState()) ? speech.voices(lang()) : null, (found, e) -> {
            ready = found != null;
            settled = true;
            if (found != null) voices = found;
            changed.run();
        });
    }

    boolean ready() {
        return ready;
    }

    /** The engine has answered, one way or the other: until then "no voice" is not yet known. */
    boolean settled() {
        return settled;
    }

    /** The installed voices as JSON [{name, label}], best first. */
    String voices() {
        return voices;
    }

    private static String lang() {
        return Locale.getDefault().toLanguageTag();
    }

    private String queue(String piece, boolean append) {
        String id = "speaker-" + (++ids);
        String voice = PaneListPrefs.text(host, PaneListPrefs.VOICE_NAME, "");
        speech.speak(piece, lang(), append, id, ServerVoice.NAME.equals(voice) ? "" : voice);
        return id;
    }

    /** The phone's voice takes a bounded length per call, so a long text is queued in pieces and only the last reports the end. */
    void read(String words, Runnable done) {
        speech.setRate(Speaker.rate(host));
        List<String> parts = SpeakText.chunks(words, SpeakText.CHUNK_CHARS);
        String last = null;
        for (int i = 0; i < parts.size(); i++) last = queue(parts.get(i), i > 0);
        endId = last;
        onEnd = done;
    }

    /** Worker thread: one piece, waited for until it ends or {@link #stop}. Nothing is said when `current` has turned false by the time the main thread gets to it. */
    void sayBlocking(String piece, BooleanSupplier current) throws InterruptedException {
        if (!ready) return;
        CountDownLatch done = new CountDownLatch(1);
        host.runOnUiThread(() -> {
            if (!current.getAsBoolean()) {
                done.countDown();
                return;
            }
            speech.setRate(Speaker.rate(host));
            endId = queue(piece, false);
            onEnd = done::countDown;
        });
        done.await();
    }

    /** Cuts what is being said and lets go of anything waiting for it. */
    void stop() {
        speech.stop();
        settle();
    }

    void shutdown() {
        speech.shutdown();
    }

    private void settle() {
        Runnable r = onEnd;
        endId = null;
        onEnd = null;
        if (r != null) r.run();
    }

    private void event(String event) {
        try {
            if (new JSONObject(event).optString("id").equals(endId)) settle();
        } catch (JSONException ignored) {
            // an event that is not ours
        }
    }
}
