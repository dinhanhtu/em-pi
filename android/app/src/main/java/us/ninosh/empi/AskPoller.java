package us.ninosh.empi;

import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.view.View;

/**
 * Reads a pane's open question or dialog on its own short period (the web panels poll every 1 to 3 s, faster than the card
 * list does), but only while the card is on a visible screen: a card never learns that its screen was hidden, so the loop
 * ends when the list stops refreshing it or the card leaves the window, and the next refresh starts it again.
 */
final class AskPoller {
    interface Read {
        /** Starts one read; `done` must run on the main thread when it ended, whatever the outcome. */
        void start(Runnable done);
    }

    /** More than a few list periods without a refresh: the screen is not showing this card any more. */
    private static final long STALE_MS = 10_000;

    private final Handler handler = new Handler(Looper.getMainLooper());
    private final View owner;
    private final long periodMs;
    private final Read read;
    private final Runnable tick = this::tick;
    private boolean wanted;
    private boolean inFlight;
    private boolean scheduled;
    private long lastRefresh;

    AskPoller(View owner, long periodMs, Read read) {
        this.owner = owner;
        this.periodMs = periodMs;
        this.read = read;
    }

    /** The card was refreshed by its list: read now if nothing is already looping, and keep looping while `wanted`. */
    void refreshed(boolean wanted) {
        this.wanted = wanted;
        lastRefresh = SystemClock.uptimeMillis();
        if (wanted && !inFlight && !scheduled) tick();
    }

    /** Read again after `delayMs` (an answer was just sent), unless a read is already running. */
    void reload(long delayMs) {
        if (!wanted) return;
        handler.removeCallbacks(tick);
        scheduled = true;
        handler.postDelayed(tick, delayMs);
    }

    void stop() {
        wanted = false;
        scheduled = false;
        handler.removeCallbacks(tick);
    }

    private void tick() {
        scheduled = false;
        if (!wanted || inFlight) return;
        inFlight = true;
        read.start(() -> {
            inFlight = false;
            boolean alive = wanted && owner.isAttachedToWindow() && SystemClock.uptimeMillis() - lastRefresh < STALE_MS;
            if (alive && !scheduled) {
                scheduled = true;
                handler.postDelayed(tick, periodMs);
            }
        });
    }
}
