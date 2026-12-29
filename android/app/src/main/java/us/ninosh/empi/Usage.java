package us.ninosh.empi;

import android.content.Context;
import android.os.Handler;
import android.os.Looper;

import java.io.IOException;
import java.util.List;

/**
 * The app's side of the usage log the dashboard already keeps (web usage.ts): screens opened and how long they were held, the
 * controls tapped, taps that did nothing, failed requests and crashes, sent in batches to /api/usage. It records names, never
 * what was typed or read. Own switch, in Settings: the dashboard in a browser has its own.
 */
final class Usage {
    private static final long EVERY_MS = 30_000;
    private static final long MIN_DWELL_MS = 1000;
    private static final long CRASH_WAIT_MS = 1500;

    private static final UsageQueue QUEUE = new UsageQueue();
    private static final UsageLogic.Outage OUTAGE = new UsageLogic.Outage();
    private static final Handler MAIN = new Handler(Looper.getMainLooper());

    private static volatile Context app;
    private static volatile boolean off;
    private static volatile String screen = "panes";
    private static boolean started;
    private static boolean visible;
    private static long shownAt;
    private static long heldMs;

    private Usage() {}

    /** From the main activity's onCreate: reads the switch, begins the periodic send and the crash report. */
    static void start(Context ctx) {
        app = ctx.getApplicationContext();
        off = PaneListPrefs.flag(app, PaneListPrefs.USAGE_OFF, false);
        if (started) return;
        started = true;
        MAIN.postDelayed(new Runnable() {
            @Override
            public void run() {
                flush(false);
                MAIN.postDelayed(this, EVERY_MS);
            }
        }, EVERY_MS);
        Thread.UncaughtExceptionHandler before = Thread.getDefaultUncaughtExceptionHandler();
        Thread.setDefaultUncaughtExceptionHandler((t, e) -> {
            try {
                track("error", UsageLogic.errorLabel(crashName(e), screen, version()), 0);
                flush(true);
            } catch (RuntimeException ignored) {
                // a failing report must not hide the crash
            }
            if (before != null) before.uncaughtException(t, e);
        });
    }

    private static String version() {
        try {
            return app.getPackageManager().getPackageInfo(app.getPackageName(), 0).versionName;
        } catch (android.content.pm.PackageManager.NameNotFoundException e) {
            return "?";
        }
    }

    static boolean on() {
        return !off;
    }

    static void setOn(Context ctx, boolean on) {
        off = !on;
        PaneListPrefs.setFlag(ctx, PaneListPrefs.USAGE_OFF, !on);
        if (!on) QUEUE.clear();
    }

    static void track(String kind, String label, long ms) {
        if (off || label == null || label.isEmpty()) return;
        if (QUEUE.add(new UsageQueue.Event(System.currentTimeMillis(), kind, label, ms))) flush(false);
    }

    /** A screen opened (same names as the dashboard: panes, pane, inbox, pins); the one before it is closed with its dwell. */
    static void screen(String name) {
        closeScreen();
        screen = name;
        if (visible) shownAt = System.currentTimeMillis();
        track("view", name, 0);
    }

    static void resume() {
        visible = true;
        shownAt = System.currentTimeMillis();
    }

    static void pause() {
        closeScreen();
        visible = false;
        flush(false);
    }

    private static void closeScreen() {
        if (shownAt != 0) heldMs += System.currentTimeMillis() - shownAt;
        shownAt = 0;
        if (heldMs > MIN_DWELL_MS) track("dwell", screen, heldMs);
        heldMs = 0;
    }

    /** From NativeApi after each answer; `contentType` tells the tunnel's error page from the dashboard's own JSON. */
    static void request(String method, String path, int status, String contentType) {
        if (off) return;
        boolean page = UsageLogic.gatewayPage(status, contentType);
        String route = UsageLogic.apiLabel(method, path, status);
        String out = OUTAGE.seen(status, page, route);
        if (out != null) track("apifail", out, 0);
        else if (!page && UsageLogic.worthReporting(status, path, method)) track("apifail", route, 0);
    }

    /** Sends what is waiting. A crash waits a moment for the send, because the process is about to go. */
    private static void flush(boolean wait) {
        Context ctx = app;
        if (ctx == null) return;
        List<UsageQueue.Event> batch = QUEUE.take();
        if (batch.isEmpty()) return;
        Thread t = new Thread(() -> send(ctx, batch), "usage");
        t.start();
        if (!wait) return;
        try {
            t.join(CRASH_WAIT_MS);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
    }

    private static void send(Context ctx, List<UsageQueue.Event> batch) {
        try {
            NativeApi.post(ctx, "/api/usage", UsageQueue.json(batch));
        } catch (NativeApi.Refusal r) {
            // a 5xx is the dashboard's trouble and may pass; anything else (not paired, signed out, refused) will not by itself
            if (r.status >= 500) QUEUE.putBack(batch);
        } catch (IOException e) {
            QUEUE.putBack(batch);
        }
    }

    /** The exception's own name and where in the app it was thrown: never its message, which may hold what the person typed. */
    static String crashName(Throwable e) {
        Throwable root = e;
        while (root.getCause() != null && root.getCause() != root) root = root.getCause();
        for (StackTraceElement f : root.getStackTrace()) {
            if (f.getClassName().startsWith("us.ninosh.empi")) {
                return root.getClass().getSimpleName() + " " + f.getFileName() + ":" + f.getLineNumber();
            }
        }
        return root.getClass().getSimpleName();
    }
}
