package us.ninosh.empi;

import android.app.Activity;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.os.Handler;
import android.os.Looper;
import android.util.LruCache;
import android.view.ViewGroup;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import android.widget.FrameLayout;

import org.json.JSONObject;

import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * Draws KaTeX and Mermaid (the web's Math.tsx and Mermaid.tsx) into bitmaps: one hidden WebView loads the bundled
 * libraries, draws a job at a time, is sized to the drawing and snapshotted. Drawings are cached, and the view and the
 * 5 MB of Mermaid it holds go away when nothing has been asked for a while.
 */
final class DiagramRenderer {
    private static final class Job {
        final Diagram.Request request;
        final int id;
        final List<Diagram.Ready> waiting = new ArrayList<>();
        int w, h, below, tries;

        Job(Diagram.Request request, int id) {
            this.request = request;
            this.id = id;
        }
    }

    private static final int MAX_VIEW_PIXELS = 36_000_000;
    private static final int MAX_BITMAP_PIXELS = 8_000_000;
    private static final long JOB_MS = 20_000;
    private static final long IDLE_MS = 30_000;
    private static final LruCache<String, Diagram.Image> DONE = new LruCache<String, Diagram.Image>(24 << 20) {
        @Override
        protected int sizeOf(String key, Diagram.Image v) {
            return v.bitmap.getByteCount();
        }
    };
    private static final LruCache<String, Boolean> DEAD = new LruCache<>(64);
    private static DiagramRenderer live;

    private final Activity host;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final ArrayDeque<Job> queue = new ArrayDeque<>();
    private final float density;
    private WebView web;
    private boolean loaded;
    private Job cur;
    private int seq;

    private DiagramRenderer(Activity host) {
        this.host = host;
        density = host.getResources().getDisplayMetrics().density;
    }

    static Diagram.Image cached(Diagram.Request r) {
        return DONE.get(r.key());
    }

    /** Draws `r` and calls `done` on the main thread, at once when it is already drawn. */
    static void draw(Activity host, Diagram.Request r, Diagram.Ready done) {
        Diagram.Image hit = DONE.get(r.key());
        if (hit != null || DEAD.get(r.key()) != null) {
            done.ready(hit);
            return;
        }
        if (live == null || live.host != host) {
            if (live != null) live.destroy();
            live = new DiagramRenderer(host);
        }
        live.enqueue(r, done);
    }

    private void enqueue(Diagram.Request r, Diagram.Ready done) {
        main.removeCallbacks(idle);
        if (web == null) start();
        Job job = cur != null && cur.request.key().equals(r.key()) ? cur : null;
        for (Job j : queue) if (job == null && j.request.key().equals(r.key())) job = j;
        if (job == null) {
            job = new Job(r, ++seq);
            queue.add(job);
        }
        job.waiting.add(done);
        pump();
    }

    private void start() {
        loaded = false;
        web = DiagramWeb.create(host, new Bridge(), () -> {
            loaded = true;
            pump();
        });
    }

    private void pump() {
        if (cur != null || !loaded || web == null) return;
        cur = queue.poll();
        if (cur == null) {
            main.postDelayed(idle, IDLE_MS);
            return;
        }
        Diagram.Request r = cur.request;
        main.postDelayed(timeout, JOB_MS);
        web.evaluateJavascript(String.format(Locale.US, "draw(%d,%s,%s,%b,%s,%b)", cur.id, JSONObject.quote(r.mermaid ? "mermaid" : "math"),
                JSONObject.quote(r.code), r.dark, JSONObject.quote(String.format("#%06x", r.color & 0xffffff)), r.display), null);
    }

    private final Runnable timeout = () -> finish(null);
    private final Runnable idle = this::destroy;

    private void finish(Diagram.Image image) {
        main.removeCallbacks(timeout);
        Job job = cur;
        cur = null;
        if (job == null) return;
        if (image != null) DONE.put(job.request.key(), image);
        else DEAD.put(job.request.key(), true);
        for (Diagram.Ready r : job.waiting) r.ready(image);
        pump();
    }

    private void destroy() {
        if (live == this) live = null;
        main.removeCallbacksAndMessages(null);
        if (web != null) {
            ((ViewGroup) web.getParent()).removeView(web);
            web.destroy();
            web = null;
        }
        Job job;
        while ((job = cur != null ? cur : queue.poll()) != null) {
            cur = null;
            for (Diagram.Ready r : job.waiting) r.ready(null);
        }
    }

    private void drawn(int id, int w, int h, int below) {
        if (cur == null || cur.id != id) return;
        long px = (long) Math.ceil(w * density) * (long) Math.ceil(h * density);
        if (w <= 0 || h <= 0 || px > MAX_VIEW_PIXELS) {
            finish(null);
            return;
        }
        cur.w = w;
        cur.h = h;
        cur.below = below;
        web.setLayoutParams(new FrameLayout.LayoutParams((int) Math.ceil(w * density), (int) Math.ceil(h * density)));
        web.evaluateJavascript("settle(" + id + ")", null);
    }

    private void painted(int id) {
        if (cur == null || cur.id != id || web == null) return;
        int pw = (int) Math.ceil(cur.w * density);
        int ph = (int) Math.ceil(cur.h * density);
        if ((web.getWidth() != pw || web.getHeight() != ph) && cur.tries++ < 20) {
            web.evaluateJavascript("settle(" + id + ")", null); // not laid out at the drawing's size yet
            return;
        }
        float f = Math.min(1f, (float) Math.sqrt((double) MAX_BITMAP_PIXELS / ((double) pw * ph)));
        Bitmap bmp = Bitmap.createBitmap(Math.max(1, Math.round(pw * f)), Math.max(1, Math.round(ph * f)), Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(bmp);
        c.scale(f, f);
        web.draw(c);
        finish(new Diagram.Image(bmp, cur.w, cur.h, cur.below));
    }

    /** Called on the WebView's own thread. */
    public final class Bridge {
        @JavascriptInterface
        public void drawn(int id, int w, int h, int below) {
            main.post(() -> DiagramRenderer.this.drawn(id, w, h, below));
        }

        @JavascriptInterface
        public void painted(int id) {
            main.post(() -> DiagramRenderer.this.painted(id));
        }

        @JavascriptInterface
        public void failed(int id) {
            main.post(() -> {
                if (cur != null && cur.id == id) finish(null);
            });
        }
    }
}
