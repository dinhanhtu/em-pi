package us.ninosh.empi;

import android.app.Activity;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.View;
import android.widget.HorizontalScrollView;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.json.JSONObject;

import java.util.Collections;
import java.util.List;

/**
 * The pictures of a pane's session (web PaneImages.tsx): the live screen is plain text, so a pasted screenshot only
 * reads "[Image #1]" there. A closed header and a strip of thumbnails; a tap opens one full size. A pane can be live
 * while its session file is gone: the strip then stops asking and says the pictures are the last ones.
 */
final class PaneTxImages {
    private static final long SESSION_MS = 60000;
    private static final long PAGE_MS = 15000;
    private static final int MAX = 8;
    private static final int PAGE_LIMIT = 100;

    private final Activity host;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final LinearLayout box;
    private final Runnable pollSession = this::pollSession;
    private final Runnable pollPage = this::pollPage;
    private Palette p;
    private String paneId;
    private String sessionId;
    private List<String> urls = Collections.emptyList();
    private boolean stopped;
    private boolean open;
    private boolean shown;

    PaneTxImages(Activity host, Palette p) {
        this.host = host;
        this.p = p;
        box = UiKit.column(host);
        box.setVisibility(View.GONE);
    }

    View view() {
        return box;
    }

    /** A different pane starts over. */
    void setPane(String id) {
        if (id.equals(paneId)) return;
        paneId = id;
        sessionId = null;
        urls = Collections.emptyList();
        stopped = false;
        draw();
        if (shown) restart();
    }

    void show() {
        shown = true;
        restart();
    }

    void hide() {
        shown = false;
        handler.removeCallbacks(pollSession);
        handler.removeCallbacks(pollPage);
    }

    void release() {
        hide();
    }

    void relook(Palette next) {
        p = next;
        draw();
    }

    private void restart() {
        hide();
        shown = true;
        if (paneId == null) return;
        pollSession();
    }

    private void pollSession() {
        String pane = paneId;
        Bg.run(host, () -> new JSONObject(NativeApi.get(host, PaneHeadHttp.path(pane, "session"))).optString("id"), (id, e) -> {
            if (!shown || !pane.equals(paneId)) return;
            if (id != null && !id.isEmpty() && !id.equals(sessionId)) {
                // A new session for the pane is followed as before.
                sessionId = id;
                stopped = false;
                handler.removeCallbacks(pollPage);
                pollPage();
            }
            handler.postDelayed(pollSession, SESSION_MS);
        });
    }

    private void pollPage() {
        String session = sessionId;
        if (session == null || stopped) return;
        Bg.run(host, () -> PaneTxPage.parse(NativeApi.get(host, "/api/sessions/" + session + "?limit=" + PAGE_LIMIT)), (page, e) -> {
            if (!shown || !session.equals(sessionId)) return;
            List<String> before = urls;
            boolean wasStopped = stopped;
            if (page != null) urls = PaneTxLogic.recentImages(page.entries, MAX);
            else if (PaneTxLogic.sessionGone(e)) stopped = true;
            // The strip is kept as it is while nothing changed, so a reader scrolling it is not moved.
            if (!urls.equals(before) || stopped != wasStopped) draw();
            if (!stopped) handler.postDelayed(pollPage, PAGE_MS);
        });
    }

    private void draw() {
        box.removeAllViews();
        box.setVisibility(urls.isEmpty() ? View.GONE : View.VISIBLE);
        if (urls.isEmpty()) return;
        box.setBackground(UiKit.shape(host, p.surface, p.surface, 0, 0));
        View rule = new View(host);
        rule.setBackgroundColor(p.border);
        box.addView(rule, new LinearLayout.LayoutParams(-1, Math.max(1, UiKit.dp(host, 1))));
        TextView head = UiKit.text(host, (open ? "\u25be " : "\u25b8 ") + "Recent images \u00b7 " + urls.size(), 13, p.muted, false);
        head.setGravity(Gravity.CENTER_VERTICAL);
        head.setMinHeight(UiKit.dp(host, 44));
        head.setPadding(UiKit.dp(host, 14), 0, UiKit.dp(host, 14), 0);
        head.setOnClickListener(v -> {
            open = !open;
            draw();
        });
        box.addView(head, new LinearLayout.LayoutParams(-1, -2));
        if (!open) return;
        HorizontalScrollView scroll = new HorizontalScrollView(host);
        scroll.setHorizontalScrollBarEnabled(false);
        LinearLayout strip = UiKit.row(host);
        strip.setPadding(UiKit.dp(host, 12), 0, UiKit.dp(host, 12), UiKit.dp(host, 10));
        for (String url : urls) strip.addView(thumb(url), UiKit.lp(-2, UiKit.dp(host, 96), 0, 0, UiKit.dp(host, 8), 0));
        scroll.addView(strip);
        box.addView(scroll);
        if (stopped) {
            TextView note = UiKit.text(host, "This session is no longer there \u2014 these are its last pictures.", 13, p.muted, false);
            note.setPadding(UiKit.dp(host, 14), 0, UiKit.dp(host, 14), UiKit.dp(host, 10));
            box.addView(note);
        }
    }

    private ImageView thumb(String url) {
        ImageView v = new ImageView(host);
        v.setAdjustViewBounds(true);
        v.setMaxWidth(Math.round(PaneTxPicture.screenWidth(host) * 0.7f));
        v.setMinimumWidth(UiKit.dp(host, 44));
        v.setScaleType(ImageView.ScaleType.FIT_CENTER);
        v.setBackground(UiKit.shape(host, Palette.mix(p.accentText, p.surface, 0.10f), 0, 0, 8));
        v.setContentDescription("Open image full size");
        PaneTxPicture.rounded(host, v);
        v.setOnClickListener(x -> PaneTxPicture.open(host, p, url));
        PaneTxPicture.load(host, url, UiKit.dp(host, 192), bmp -> {
            if (bmp != null) v.setImageBitmap(bmp);
        });
        return v;
    }
}
