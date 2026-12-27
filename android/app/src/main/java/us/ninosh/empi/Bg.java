package us.ninosh.empi;

import android.app.Activity;

import java.io.IOException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Runs a request off the main thread and hands its result back on it, dropped when the activity is gone by then. */
final class Bg {
    interface Work<T> {
        T run() throws Exception;
    }

    interface Done<T> {
        /** Exactly one of `value` and `error` is set. A {@link NativeApi.Refusal} means the server was reached. */
        void done(T value, IOException error);
    }

    private static final ExecutorService POOL = Executors.newCachedThreadPool();

    private Bg() {}

    static <T> void run(Activity host, Work<T> work, Done<T> done) {
        POOL.execute(() -> {
            T value = null;
            IOException error = null;
            try {
                value = work.run();
            } catch (IOException e) {
                error = e;
            } catch (Exception e) {
                // an answer that is not what the server sends (a login page, say): a refusal in words, not a crash
                error = new NativeApi.Refusal("The server's answer was not understood.", 0);
            }
            T v = value;
            IOException err = error;
            host.runOnUiThread(() -> {
                if (!host.isDestroyed() && !host.isFinishing()) done.done(v, err);
            });
        });
    }
}
