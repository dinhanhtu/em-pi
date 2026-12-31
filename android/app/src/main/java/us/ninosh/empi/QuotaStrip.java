package us.ninosh.empi;

import android.app.Activity;
import android.text.SpannableStringBuilder;
import android.text.Spanned;
import android.text.style.ForegroundColorSpan;
import android.view.Gravity;
import android.view.View;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.List;

/**
 * One line under the dock with the tightest quota window of each AI provider ("Claude 5h 82%  Alibaba 40%"), read from
 * /api/quota every minute while the app is in front. Absent until there is something to say. Tapping it opens every meter
 * and reset time right under it (the Stats page's quota bars); it does not leave the screen the user is on.
 */
final class QuotaStrip {
    private static final long EVERY_MS = 60_000;

    private final Activity host;
    private final LinearLayout box;
    private final TextView view;
    private final LinearLayout panel;
    private Palette p;
    private List<String[]> rows = java.util.Collections.emptyList();
    private JSONArray providers = new JSONArray();
    private long fetchedAt;
    private boolean open;
    private boolean running;
    private final Runnable tick = this::poll;

    QuotaStrip(Activity host, Palette p) {
        this.host = host;
        this.p = p;
        view = UiKit.text(host, "", 12, p.dockText, false);
        view.setSingleLine(true);
        view.setGravity(Gravity.CENTER);
        view.setPadding(UiKit.dp(host, 12), UiKit.dp(host, 4), UiKit.dp(host, 12), UiKit.dp(host, 4));
        box = UiKit.column(host);
        box.setLayoutParams(UiKit.lp(android.view.ViewGroup.LayoutParams.MATCH_PARENT, android.view.ViewGroup.LayoutParams.WRAP_CONTENT, UiKit.dp(host, 8), 0, UiKit.dp(host, 8), UiKit.dp(host, 4)));
        box.addView(view, new LinearLayout.LayoutParams(android.view.ViewGroup.LayoutParams.MATCH_PARENT, android.view.ViewGroup.LayoutParams.WRAP_CONTENT));
        panel = UiKit.column(host);
        panel.setPadding(UiKit.dp(host, 12), UiKit.dp(host, 8), UiKit.dp(host, 12), UiKit.dp(host, 8));
        panel.setVisibility(View.GONE);
        box.addView(panel, new LinearLayout.LayoutParams(android.view.ViewGroup.LayoutParams.MATCH_PARENT, android.view.ViewGroup.LayoutParams.WRAP_CONTENT));
        frost();
        view.setOnClickListener(v -> {
            open = !open;
            draw();
        });
        view.setContentDescription("AI quota remaining");
        box.setVisibility(View.GONE);
    }

    View view() {
        return box;
    }

    /** The line as plain words: each provider's label and tightest window, two spaces apart. */
    static String text(List<String[]> rows) {
        StringBuilder s = new StringBuilder();
        for (String[] r : rows) {
            if (s.length() > 0) s.append("  ");
            s.append(r[0]).append(' ').append(r[1]);
        }
        return s.toString();
    }

    /** The strip is frosted like the dock above it: the sheet colour and the theme's hairline. */
    private void frost() {
        box.setBackground(UiKit.shape(host, p.sheet, p.dockHair, 1, 14));
    }

    void relook(Palette next) {
        p = next;
        view.setTextColor(p.dockText);
        frost();
        view.setTextSize(android.util.TypedValue.COMPLEX_UNIT_SP, UiKit.sp(host, 12));
        draw();
    }

    void start() {
        if (running) return;
        running = true;
        poll();
    }

    void stop() {
        running = false;
        view.removeCallbacks(tick);
    }

    private void poll() {
        if (!running) return;
        Bg.run(host, () -> {
            return new JSONObject(NativeApi.get(host, "/api/quota"));
        }, (read, e) -> {
            // a failed read keeps the last line: a quota figure a minute old beats a blank
            if (read != null) {
                JSONArray ps = read.optJSONArray("providers");
                providers = ps == null ? new JSONArray() : ps;
                fetchedAt = read.optLong("fetchedAt", 0);
                rows = StatsLogic.quotaWorst(providers, true);
                draw();
            }
            if (running) view.postDelayed(tick, EVERY_MS);
        });
    }

    private void draw() {
        if (rows.isEmpty()) {
            box.setVisibility(View.GONE);
            return;
        }
        // the arrow leads: a trailing one is what a one-line strip clips first on a narrow phone
        SpannableStringBuilder line = new SpannableStringBuilder(open ? "\u25b4  " : "\u25be  ");
        for (String[] r : rows) {
            if (line.length() > 3) line.append("  ");
            line.append(r[0]).append(' ');
            int from = line.length();
            line.append(r[1]);
            int tone = Integer.parseInt(r[2]);
            if (tone != PaneHeadFormat.OK) line.setSpan(new ForegroundColorSpan(tone == PaneHeadFormat.BAD ? p.bad : p.warn), from, line.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
        }
        view.setText(line);
        panel.removeAllViews();
        panel.setVisibility(open ? View.VISIBLE : View.GONE);
        if (open) StatsQuota.bars(host, p, panel, providers, fetchedAt);
        box.setVisibility(View.VISIBLE);
    }
}
