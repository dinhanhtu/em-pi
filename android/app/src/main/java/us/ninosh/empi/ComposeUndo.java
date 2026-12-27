package us.ninosh.empi;

import android.os.Handler;
import android.os.Looper;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * A one-tap send that waits a few seconds so a wrong tap can be taken back (the web's pendingSend.ts). It lives here and not in
 * the card: the list rebuilds cards as panes come and go, and a send must still go out, or be undone, from the strip.
 * Every method is called on the main thread; a send itself runs off it.
 */
final class ComposeUndo {
    static final long UNDO_MS = 4000;

    interface Fire {
        void run() throws Exception;
    }

    /** The clock and threads, replaceable so the waiting can be tested without a Looper. */
    interface Env {
        Object later(long ms, Runnable r);

        void cancel(Object handle);

        void background(Runnable r);

        void main(Runnable r);
    }

    static final class Send {
        final long id;
        final String paneId;
        final String name;
        final String text;
        boolean failed;
        String error;

        Send(long id, String paneId, String name, String text) {
            this.id = id;
            this.paneId = paneId;
            this.name = name;
            this.text = text;
        }
    }

    private static ComposeUndo shared;

    private final Env env;
    private final List<Send> items = new ArrayList<>();
    private final Map<Long, Object> timers = new HashMap<>();
    private final Map<Long, Fire> fires = new HashMap<>();
    private final List<Runnable> listeners = new ArrayList<>();
    private long nextId = 1;

    ComposeUndo(Env env) {
        this.env = env;
    }

    static synchronized ComposeUndo shared() {
        if (shared == null) shared = new ComposeUndo(new AndroidEnv());
        return shared;
    }

    /** The sends of one pane, waiting or failed, oldest first. */
    List<Send> of(String paneId) {
        List<Send> out = new ArrayList<>();
        for (Send s : items) if (s.paneId.equals(paneId)) out.add(s);
        return out;
    }

    void listen(Runnable l) {
        listeners.add(l);
    }

    void unlisten(Runnable l) {
        listeners.remove(l);
    }

    private void changed() {
        for (Runnable l : new ArrayList<>(listeners)) l.run();
    }

    /** Holds `fire` for `delay` ms; a second tap on a pane that already has one waiting is ignored. */
    void queue(String paneId, String name, String text, Fire fire, long delay) {
        for (Send s : items) if (s.paneId.equals(paneId) && !s.failed) return;
        long id = nextId++;
        items.add(new Send(id, paneId, name, text));
        fires.put(id, fire);
        timers.put(id, env.later(delay, () -> now(id)));
        changed();
    }

    /** Sends a held message at once; nothing for one already gone or failed. */
    void now(long id) {
        Object timer = timers.remove(id);
        Fire fire = fires.remove(id);
        if (timer == null || fire == null) return;
        env.cancel(timer);
        env.background(() -> {
            String error = null;
            try {
                fire.run();
            } catch (Exception e) {
                error = e.getMessage() == null ? "Could not send." : e.getMessage();
            }
            String why = error;
            env.main(() -> finish(id, why));
        });
    }

    private void finish(long id, String error) {
        for (Send s : new ArrayList<>(items)) {
            if (s.id != id) continue;
            if (error == null) items.remove(s);
            else {
                s.failed = true;
                s.error = error;
            }
        }
        changed();
    }

    /** Cancels a send that has not gone out, or clears a failed one. */
    void drop(long id) {
        Object timer = timers.remove(id);
        if (timer != null) env.cancel(timer);
        fires.remove(id);
        for (Send s : new ArrayList<>(items)) if (s.id == id) items.remove(s);
        changed();
    }

    private static final class AndroidEnv implements Env {
        private final Handler handler = new Handler(Looper.getMainLooper());
        private final ExecutorService pool = Executors.newCachedThreadPool();

        @Override
        public Object later(long ms, Runnable r) {
            handler.postDelayed(r, ms);
            return r;
        }

        @Override
        public void cancel(Object handle) {
            handler.removeCallbacks((Runnable) handle);
        }

        @Override
        public void background(Runnable r) {
            pool.execute(r);
        }

        @Override
        public void main(Runnable r) {
            handler.post(r);
        }
    }
}
