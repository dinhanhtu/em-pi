package us.ninosh.empi;

import android.app.Activity;
import android.os.Handler;
import android.os.Looper;
import android.view.View;
import android.view.ViewGroup;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import java.io.IOException;

/**
 * What the Panes and Inbox screens share: a scrolling column, a banner for an unreachable server or a refusal, and a
 * refresh that repeats while the screen is visible and never overlaps itself.
 */
abstract class PollingScreen {
    protected final Activity host;
    protected Palette p;
    /** Everything the screen shows, header first. */
    protected final LinearLayout column;
    private final ScrollView scroll;
    private final LinearLayout banner;
    private final TextView bannerText;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final long periodMs;
    private boolean shown;
    private boolean inFlight;
    private final Runnable tick = this::refresh;

    PollingScreen(Activity host, Palette p, long periodMs) {
        this.host = host;
        this.p = p;
        this.periodMs = periodMs;
        scroll = new ScrollView(host);
        scroll.setFillViewport(true);
        column = UiKit.column(host);
        int pad = UiKit.dp(host, 12);
        // room under the last card for the steward bubble that rests over the corner of the tab screens
        column.setPadding(pad, pad, pad, pad + UiKit.dp(host, 64));
        scroll.addView(column, new ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        banner = UiKit.row(host);
        bannerText = new TextView(host);
        banner.setVisibility(View.GONE);
    }

    final View view() {
        return scroll;
    }

    protected final ScrollView scroller() {
        return scroll;
    }

    /** Scrolls the column so `target` is at the top; one inside a folded box lands on the box. */
    protected final void scrollTo(View target) {
        View at = target;
        while (!at.isShown() && at.getParent() instanceof View) at = (View) at.getParent();
        int y = 0;
        for (View v = at; v != column && v != null; v = v.getParent() instanceof View ? (View) v.getParent() : null) y += v.getTop();
        scroll.smoothScrollTo(0, Math.max(0, y - UiKit.dp(host, 8)));
    }

    /** Starts the reads: now, and again every period until {@link #hide}. */
    final void show() {
        shown = true;
        refresh();
    }

    final void hide() {
        shown = false;
        handler.removeCallbacks(tick);
    }

    /** Applies a changed look or night mode: the screen is built again from what it last read. */
    final void relook(Palette next) {
        p = next;
        build();
    }

    /** Builds the banner and the header into the empty column, then draws what is known. */
    protected final void build() {
        column.removeAllViews();
        banner.removeAllViews();
        banner.setBackground(UiKit.shape(host, p.wash(p.bad, 0.2f), p.bad, 1, 12));
        int pad = UiKit.dp(host, 10);
        banner.setPadding(pad, pad / 2, pad / 2, pad / 2);
        bannerText.setTextColor(p.text);
        banner.addView(bannerText, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        banner.addView(UiKit.button(host, p, "Retry", UiKit.PLAIN, v -> refresh()));
        column.addView(banner, UiKit.wide(host, 0));
        header();
        render();
    }

    final void refresh() {
        handler.removeCallbacks(tick);
        if (!shown || inFlight) return;
        inFlight = true;
        fetch();
    }

    /** Subclasses call this when a read ends: `error` null on success. */
    protected final void finished(IOException error) {
        inFlight = false;
        if (error == null) {
            banner.setVisibility(View.GONE);
        } else {
            // a refusal came from the server itself; anything else means it was not reached
            bannerText.setText(error instanceof NativeApi.Refusal ? error.getMessage() : "Not reachable. " + (error.getMessage() == null ? "" : error.getMessage()));
            banner.setVisibility(View.VISIBLE);
        }
        if (shown) handler.postDelayed(tick, periodMs);
    }

    /** Adds the fixed top of the column (search, buttons) and then the empty container that {@link #render} fills. */
    protected abstract void header();

    /** Starts one read on a background thread and ends it with {@link #finished}. */
    protected abstract void fetch();

    /** Draws the last read below the header; the cards it made before are reused. */
    protected abstract void render();

    /** How many things wait for the person: shown on the tab. */
    abstract int badge();
}
