package us.ninosh.empi;

import android.app.Activity;
import android.text.SpannableStringBuilder;
import android.text.Spanned;
import android.text.style.ForegroundColorSpan;
import android.view.Gravity;
import android.view.View;
import android.widget.TextView;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.List;

/**
 * One line under the dock with the tightest quota window of each AI provider ("Claude 5h 82%  Alibaba 40%"), read from
 * /api/quota every minute while the app is in front. Absent until there is something to say.
 */
final class QuotaStrip {
    private static final long EVERY_MS = 60_000;

    private final Activity host;
    private final TextView view;
    private Palette p;
    private List<String[]> rows = java.util.Collections.emptyList();
    private boolean running;
    private final Runnable tick = this::poll;

    QuotaStrip(Activity host, Palette p) {
        this.host = host;
        this.p = p;
        view = UiKit.text(host, "", 12, p.dockText, false);
        view.setSingleLine(true);
        view.setGravity(Gravity.CENTER);
        view.setPadding(UiKit.dp(host, 12), UiKit.dp(host, 4), UiKit.dp(host, 12), UiKit.dp(host, 4));
        view.setLayoutParams(UiKit.lp(android.view.ViewGroup.LayoutParams.MATCH_PARENT, android.view.ViewGroup.LayoutParams.WRAP_CONTENT, UiKit.dp(host, 8), 0, UiKit.dp(host, 8), UiKit.dp(host, 4)));
        frost();
        view.setContentDescription("AI quota remaining");
        view.setVisibility(View.GONE);
    }

    View view() {
        return view;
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
        view.setBackground(UiKit.shape(host, p.sheet, p.dockHair, 1, 14));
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
            JSONArray providers = new JSONObject(NativeApi.get(host, "/api/quota")).optJSONArray("providers");
            return providers == null ? java.util.Collections.<String[]>emptyList() : StatsLogic.quotaWorst(providers, true);
        }, (read, e) -> {
            // a failed read keeps the last line: a quota figure a minute old beats a blank
            if (read != null) {
                rows = read;
                draw();
            }
            if (running) view.postDelayed(tick, EVERY_MS);
        });
    }

    private void draw() {
        if (rows.isEmpty()) {
            view.setVisibility(View.GONE);
            return;
        }
        SpannableStringBuilder line = new SpannableStringBuilder();
        for (String[] r : rows) {
            if (line.length() > 0) line.append("  ");
            line.append(r[0]).append(' ');
            int from = line.length();
            line.append(r[1]);
            int tone = Integer.parseInt(r[2]);
            if (tone != PaneHeadFormat.OK) line.setSpan(new ForegroundColorSpan(tone == PaneHeadFormat.BAD ? p.bad : p.warn), from, line.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
        }
        view.setText(line);
        view.setVisibility(View.VISIBLE);
    }
}
