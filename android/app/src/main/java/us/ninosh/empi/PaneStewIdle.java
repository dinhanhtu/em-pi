package us.ninosh.empi;

import android.app.Activity;
import android.os.Handler;
import android.os.Looper;

import java.io.IOException;

/**
 * A command the server only types into an idle agent (web/src/idleRetry.ts): the pane someone is talking to is working
 * whenever they look, so the command is tried again every 4 s for up to 10 minutes until the run ends. One run at a time.
 */
final class PaneStewIdle {
    static final String DONE = "done";
    static final String STOPPED = "stopped";
    static final String GAVE_UP = "gave up";
    static final long WAIT_MS = 4000;
    static final int TRIES = 150;

    interface Outcome {
        /** `end` is {@link #DONE}, {@link #STOPPED} or {@link #GAVE_UP}; any other failure comes as `error` with `end` null. */
        void done(String end, IOException error);
    }

    private final Activity host;
    private final Handler later = new Handler(Looper.getMainLooper());
    private boolean running;
    private boolean waiting;
    private int gen;
    private Outcome outcome;

    PaneStewIdle(Activity host) {
        this.host = host;
    }

    boolean running() {
        return running;
    }

    /** Running but between two tries: the agent is busy and a tap on the button cancels. */
    boolean waiting() {
        return waiting;
    }

    /** `onWaiting` runs each time the agent turns out to be busy; `end` gets the outcome once. */
    void start(Bg.Work<?> attempt, Runnable onWaiting, Outcome end) {
        if (running) return;
        running = true;
        waiting = false;
        outcome = end;
        try0(++gen, 0, attempt, onWaiting);
    }

    /** The person cancelled or left the page: the pending retry never runs. */
    void cancel() {
        if (!running) return;
        gen++;
        later.removeCallbacksAndMessages(null);
        finish(STOPPED, null);
    }

    private void try0(int mine, int i, Bg.Work<?> attempt, Runnable onWaiting) {
        Bg.run(host, attempt, (v, e) -> {
            if (gen != mine) return;
            if (e == null) {
                finish(DONE, null);
            } else if (!PaneStewLogic.busy(e)) {
                finish(null, e);
            } else if (i >= TRIES) {
                finish(GAVE_UP, null);
            } else {
                waiting = true;
                onWaiting.run();
                later.postDelayed(() -> {
                    if (gen == mine) try0(mine, i + 1, attempt, onWaiting);
                }, WAIT_MS);
            }
        });
    }

    private void finish(String end, IOException error) {
        running = false;
        waiting = false;
        Outcome o = outcome;
        outcome = null;
        o.done(end, error);
    }

    /** Leaving for good: nothing more is tried and nobody is told. */
    void release() {
        gen++;
        later.removeCallbacksAndMessages(null);
        running = false;
        waiting = false;
        outcome = null;
    }
}
