package us.ninosh.empi;

import android.app.Activity;

import java.io.File;
import java.util.List;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.function.BooleanSupplier;

/** Reads a text in the host's natural voice piece by piece (web serverVoice.ts speakServer): the next piece is made while one plays. */
final class HostReader {
    /** Reads one piece with the phone's own voice and returns when it ends or is cut. */
    interface Backup {
        void say(String piece) throws InterruptedException;
    }

    private final Activity host;
    private final ServerVoice server;
    private final ClipPlayer clips;

    HostReader(Activity host, ServerVoice server, ClipPlayer clips) {
        this.host = host;
        this.server = server;
        this.clips = clips;
    }

    /** `current` says, on any thread, whether this reading is still the wanted one; once it is not, the worker stops quietly. `done` runs on the main thread after the last piece. */
    void read(String words, float rate, BooleanSupplier current, Backup backup, Runnable done) {
        List<String> parts = SpeakText.pieces(words);
        ExecutorService fetcher = Executors.newSingleThreadExecutor();
        Thread worker = new Thread(() -> {
            Future<File> next = fetch(fetcher, current, parts.get(0));
            try {
                for (int i = 0; i < parts.size() && current.getAsBoolean(); i++) {
                    File clip = take(next);
                    next = i + 1 < parts.size() ? fetch(fetcher, current, parts.get(i + 1)) : null;
                    boolean played = clip != null && clips.play(clip, rate, current);
                    if (clip != null) clip.delete();
                    if (!played && current.getAsBoolean()) backup.say(parts.get(i));
                }
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            } finally {
                fetcher.shutdownNow();
                drop(next);
            }
            host.runOnUiThread(done);
        }, "host-voice");
        worker.setDaemon(true);
        worker.start();
    }

    private Future<File> fetch(ExecutorService fetcher, BooleanSupplier current, String text) {
        return fetcher.submit(() -> {
            if (!server.ready() || !current.getAsBoolean()) return null;
            File clip = server.clip(host, text);
            if (clip != null && !current.getAsBoolean()) {
                clip.delete();
                return null;
            }
            return clip;
        });
    }

    private static File take(Future<File> fetched) throws InterruptedException {
        try {
            return fetched.get();
        } catch (ExecutionException e) {
            return null;
        }
    }

    /** A clip made for a piece that was never played is not left in the cache. */
    private static void drop(Future<File> fetched) {
        if (fetched == null || !fetched.isDone() || fetched.isCancelled()) return;
        try {
            File clip = fetched.get();
            if (clip != null) clip.delete();
        } catch (InterruptedException | ExecutionException e) {
            // nothing was made
        }
    }
}
