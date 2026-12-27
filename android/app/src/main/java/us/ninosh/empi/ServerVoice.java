package us.ninosh.empi;

import android.content.Context;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;

/**
 * The natural voice the host makes (web serverVoice.ts): whether it has one, and one short piece of text as a WAV clip.
 * Anything that goes wrong hands that piece to the phone's own voice, so nothing is left unread.
 */
final class ServerVoice {
    /** The voice's name in the picker and in what is stored (the same string the web keeps). */
    static final String NAME = "server:piper";
    /** After a failed request the phone's voice is used for this long, so one bad moment is not repeated per sentence. */
    private static final long RETRY_AFTER_MS = 30_000;
    private static final long REPROBE_MS = 60_000;

    private volatile boolean available;
    private volatile long failedAt;
    private long probedAt;

    boolean ready() {
        return available && System.currentTimeMillis() - failedAt > RETRY_AFTER_MS;
    }

    /** True once a minute at most while the host has not said it has a voice: a server that was unreachable at start may be later. */
    synchronized boolean claimProbe() {
        long now = System.currentTimeMillis();
        if (available || now - probedAt < REPROBE_MS) return false;
        probedAt = now;
        return true;
    }

    /** Off the main thread: asks the host whether it has a voice. */
    boolean probe(Context ctx) {
        try {
            available = new JSONObject(NativeApi.get(ctx, "/api/tts")).optBoolean("available", false);
        } catch (IOException | JSONException e) {
            available = false;
        }
        return available;
    }

    /** Off the main thread: `text` as a clip in the cache folder, or null when the host has no voice for it (501) or failed. */
    File clip(Context ctx, String text) {
        File file = null;
        try {
            byte[] audio = NativeApi.postBytes(ctx, "/api/tts", new JSONObject().put("text", text).toString());
            if (audio.length == 0) throw new IOException("The host's voice answered with no audio.");
            file = File.createTempFile("tts", ".wav", ctx.getCacheDir());
            try (FileOutputStream out = new FileOutputStream(file)) {
                out.write(audio);
            }
            return file;
        } catch (NativeApi.Refusal r) {
            // no host voice for this piece's language: the phone reads it, and the host stays in use
            if (r.status != 501) failedAt = System.currentTimeMillis();
        } catch (IOException | JSONException e) {
            failedAt = System.currentTimeMillis();
            if (file != null) file.delete();
        }
        return null;
    }
}
