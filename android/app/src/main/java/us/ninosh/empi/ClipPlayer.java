package us.ninosh.empi;

import android.app.Activity;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.media.PlaybackParams;

import java.io.File;
import java.io.IOException;
import java.util.concurrent.CountDownLatch;
import java.util.function.BooleanSupplier;

/**
 * Plays the host's voice clips one at a time (web serverVoice.ts play()). A MediaPlayer wants the main thread's looper, while the
 * reading that feeds it waits on a worker thread, so {@link #play} blocks that worker until the clip ends or is cut.
 */
final class ClipPlayer {
    private final Activity host;
    private MediaPlayer player; // main thread only
    private CountDownLatch playing;

    ClipPlayer(Activity host) {
        this.host = host;
    }

    /** Worker thread: plays `clip` at `rate` times normal speed; true only when it played to its end. `current` is asked on the main thread, so a reading cut meanwhile never starts. */
    boolean play(File clip, float rate, BooleanSupplier current) throws InterruptedException {
        CountDownLatch done = new CountDownLatch(1);
        boolean[] finished = new boolean[1];
        host.runOnUiThread(() -> {
            if (!current.getAsBoolean()) {
                done.countDown();
                return;
            }
            MediaPlayer m = new MediaPlayer();
            player = m;
            playing = done;
            try {
                m.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build());
                m.setDataSource(clip.getPath());
                m.setOnPreparedListener(x -> start(x, rate));
                m.setOnCompletionListener(x -> {
                    finished[0] = true;
                    end(x);
                });
                m.setOnErrorListener((x, what, extra) -> {
                    end(x);
                    return true;
                });
                m.prepareAsync();
            } catch (IOException | IllegalStateException | SecurityException e) {
                end(m);
            }
        });
        done.await();
        return finished[0];
    }

    /** Main thread: stops what is playing; the waiting worker is let go. */
    void cut() {
        MediaPlayer m = player;
        if (m != null) end(m);
    }

    private void end(MediaPlayer m) {
        if (player == m) {
            player = null;
            CountDownLatch done = playing;
            playing = null;
            if (done != null) done.countDown();
        }
        m.release();
    }

    private static void start(MediaPlayer m, float rate) {
        if (rate != 1f) {
            try {
                m.setPlaybackParams(new PlaybackParams().setSpeed(rate));
            } catch (IllegalArgumentException | IllegalStateException e) {
                // a device that refuses the speed reads at its normal pace
            }
        }
        m.start();
    }
}
