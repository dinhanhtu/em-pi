package us.ninosh.empi;

import android.Manifest;
import android.content.Context;
import android.content.pm.PackageManager;
import android.media.MediaRecorder;
import android.os.Build;
import android.util.Base64;
import android.webkit.JavascriptInterface;

import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;

/**
 * The composer's mic, recorded by the app instead of by the WebView. Chromium's own capture can fail on a phone with
 * "Could not start audio source" while the plain Android recorder works, so the page prefers this when it exists
 * (web/src/ui/MicButton.tsx). The clip is AAC in an MP4 container; the host's ffmpeg decodes it like any phone recording.
 */
final class Recorder {
    static final String NAME = "EmPiRecorder";

    private final Context ctx;
    private final Runnable askPermission;
    private MediaRecorder rec;
    private File file;

    /** `askPermission` shows Android's RECORD_AUDIO prompt; it runs on any thread. */
    Recorder(Context ctx, Runnable askPermission) {
        this.ctx = ctx;
        this.askPermission = askPermission;
    }

    /** Starts recording; "" when it is running, else the reason it is not. */
    @JavascriptInterface
    public synchronized String start() {
        release();
        if (ctx.checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            askPermission.run();
            return "Microphone permission is off for em-pi. Allow it in the prompt, then tap the mic again.";
        }
        try {
            file = File.createTempFile("clip", ".m4a", ctx.getCacheDir());
            MediaRecorder r = Build.VERSION.SDK_INT >= 31 ? new MediaRecorder(ctx) : new MediaRecorder();
            rec = r;
            r.setAudioSource(MediaRecorder.AudioSource.MIC);
            r.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4);
            r.setAudioEncoder(MediaRecorder.AudioEncoder.AAC);
            r.setAudioChannels(1);
            r.setAudioSamplingRate(44100);
            r.setAudioEncodingBitRate(64000);
            r.setOutputFile(file.getAbsolutePath());
            r.prepare();
            r.start();
            return "";
        } catch (IOException | RuntimeException e) {
            release();
            return e.getClass().getSimpleName() + ": " + e.getMessage();
        }
    }

    /** Stops and returns the clip as base64, or "!" and the reason when there is none. */
    @JavascriptInterface
    public synchronized String stop() {
        MediaRecorder r = rec;
        File f = file;
        rec = null;
        file = null;
        if (r == null || f == null) return "!Not recording.";
        try {
            r.stop();
        } catch (RuntimeException e) {
            // stop() throws when nothing was captured, e.g. a tap-tap
            drop(r, f);
            return "!That was too short to hear.";
        }
        r.release();
        try (FileInputStream in = new FileInputStream(f)) {
            byte[] bytes = new byte[(int) f.length()];
            int off = 0;
            while (off < bytes.length) {
                int n = in.read(bytes, off, bytes.length - off);
                if (n < 0) break;
                off += n;
            }
            return Base64.encodeToString(bytes, 0, off, Base64.NO_WRAP);
        } catch (IOException e) {
            return "!Could not read the recording: " + e.getMessage();
        } finally {
            f.delete();
        }
    }

    /** Frees the recorder and its temp file; safe when nothing is recording. */
    synchronized void release() {
        MediaRecorder r = rec;
        File f = file;
        rec = null;
        file = null;
        if (r != null) {
            try {
                r.stop();
            } catch (RuntimeException e) {
                // never started, or nothing captured
            }
            r.release();
        }
        if (f != null) f.delete();
    }

    private static void drop(MediaRecorder r, File f) {
        r.release();
        f.delete();
    }
}
