package us.ninosh.empi;

import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;

/**
 * Keeps one connection to the paired server's event stream (/api/events) and shows what arrives as notifications. A
 * WebView cannot receive web push and Firebase would need a Google account and a relay, so this is a foreground
 * service with a quiet ongoing notification, the way self-hosted notifiers work.
 */
public final class EventService extends Service {
    private static final int FOREGROUND_ID = 2;
    private volatile Thread worker;
    private volatile boolean stopped;

    static void start(Context ctx) {
        if (Session.wanted(ctx)) ctx.startForegroundService(new Intent(ctx, EventService.class));
    }

    static void stop(Context ctx) {
        ctx.stopService(new Intent(ctx, EventService.class));
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        Notices.createChannels(this);
        if (Build.VERSION.SDK_INT >= 34) startForeground(FOREGROUND_ID, Notices.ongoing(this), ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
        else startForeground(FOREGROUND_ID, Notices.ongoing(this));
        if (!Session.wanted(this)) {
            stopSelf();
            return START_NOT_STICKY;
        }
        if (worker == null) {
            stopped = false;
            worker = new Thread(this::run, "em-pi-events");
            worker.start();
        }
        return START_STICKY;
    }

    private void run() {
        int failures = 0;
        while (!stopped) {
            try {
                if (listen(Session.server(this))) failures = 0;
            } catch (IOException e) {
                // The paired address did not answer (away from the tailnet, say): try the public one before waiting.
                String fallback = Session.fallback(this);
                try {
                    if (fallback != null && listen(fallback)) failures = 0;
                } catch (IOException again) {
                    // the network dropped or the server restarted: wait and reconnect
                }
            }
            if (stopped) break;
            try {
                Thread.sleep(Backoff.delayMs(failures++));
            } catch (InterruptedException e) {
                break;
            }
        }
    }

    /** One connection. True when it was established (so the next failure starts the back-off over). */
    private boolean listen(String server) throws IOException {
        String cookie = Session.cookie(this, server);
        if (server == null || cookie == null) return false;
        HttpURLConnection c = (HttpURLConnection) new URL(server + "/api/events").openConnection();
        try {
            c.setRequestProperty("Cookie", cookie);
            c.setRequestProperty("Accept", "text/event-stream");
            c.setConnectTimeout(15_000);
            c.setReadTimeout(45_000); // the server sends a comment every 15 s
            int status = c.getResponseCode();
            if (status == 401 || status == 403) {
                stopped = true; // revoked: the app shows the pairing screen when it is next opened
                stopSelf();
                return false;
            }
            if (status != 200) return false;
            SseLines lines = new SseLines();
            try (BufferedReader in = new BufferedReader(new InputStreamReader(c.getInputStream(), StandardCharsets.UTF_8))) {
                String line;
                while (!stopped && (line = in.readLine()) != null) {
                    String event = lines.feed(line);
                    if (event != null) Notices.show(this, event);
                }
            }
            return true;
        } finally {
            c.disconnect();
        }
    }

    @Override
    public void onDestroy() {
        stopped = true;
        Thread t = worker;
        if (t != null) t.interrupt();
        worker = null;
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
