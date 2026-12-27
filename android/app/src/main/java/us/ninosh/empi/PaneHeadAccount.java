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

import java.util.ArrayList;
import java.util.List;

/**
 * Which model, provider and account a pane's agent runs on, what is left of its quota and how full its context is
 * (GET /api/panes/<id>/account, web/src/ui/PaneAccount.tsx). Read only while the section is open, and again every 30 s.
 */
final class PaneHeadAccount implements PaneSection {
    private static final long REFRESH_MS = 30_000;
    private static final long STALE_MS = 300_000;

    private final Activity host;
    private final Palette p;
    private final LinearLayout root;
    private final TextView toggle;
    private final LinearLayout body;
    private String paneId = "";
    private boolean open;
    private boolean inFlight;
    private long readAt;
    private JSONObject data;
    private String error = "";

    PaneHeadAccount(Activity host, Palette p) {
        this.host = host;
        this.p = p;
        root = UiKit.column(host);
        toggle = UiKit.text(host, "", 13, p.accentText, true);
        toggle.setMinHeight(UiKit.dp(host, 44));
        toggle.setGravity(Gravity.CENTER_VERTICAL);
        toggle.setOnClickListener(v -> {
            open = !open;
            readAt = 0;
            update(null, System.currentTimeMillis());
        });
        body = UiKit.column(host);
        root.addView(toggle);
        root.addView(body);
    }

    @Override
    public View view() {
        return root;
    }

    @Override
    public void update(PaneInfo pane, long now) {
        if (pane != null) paneId = pane.id;
        toggle.setText((open ? "Hide" : "Show") + " model, account and quota " + (open ? "\u25b4" : "\u25be"));
        body.setVisibility(open ? View.VISIBLE : View.GONE);
        if (!open || inFlight || paneId.isEmpty() || now - readAt < REFRESH_MS) return;
        inFlight = true;
        String path = PaneHeadHttp.path(paneId, "account");
        Bg.run(host, () -> new JSONObject(NativeApi.get(host, path)), (v, e) -> {
            inFlight = false;
            readAt = System.currentTimeMillis();
            if (v != null) data = v;
            error = e == null ? "" : e.getMessage();
            render(readAt);
        });
    }

    /** "omp · anthropic · me@x": the agent, the provider when it differs, and the account when known. */
    static String who(JSONObject a) {
        List<String> parts = new ArrayList<>();
        parts.add(a.optString("agent", ""));
        String provider = a.isNull("provider") ? "" : a.optString("provider", "");
        if (!provider.isEmpty() && !provider.equals(a.optString("agent", ""))) parts.add(provider);
        if (!a.isNull("account") && !a.optString("account", "").isEmpty()) parts.add(a.optString("account"));
        parts.removeIf(String::isEmpty);
        return String.join(" \u00b7 ", parts);
    }

    /** The short line under the name: model, each quota window, the context and a compaction warning. */
    static List<PaneHeadFormat.Part> summary(JSONObject a, long now) {
        List<PaneHeadFormat.Part> parts = new ArrayList<>();
        JSONObject ctx = a.optJSONObject("context");
        if (ctx != null && !ctx.isNull("model")) parts.add(new PaneHeadFormat.Part(PaneHeadFormat.shortModel(ctx.optString("model")), PaneHeadFormat.OK));
        JSONArray windows = a.optJSONArray("windows");
        int count = windows == null ? 0 : windows.length();
        for (int i = 0; i < count; i++) parts.add(PaneHeadFormat.quotaPart(windows.optJSONObject(i), now));
        JSONArray candidates = a.optJSONArray("candidates");
        if (count == 0 && (candidates != null && candidates.length() > 0 || a.optBoolean("canDetect"))) parts.add(new PaneHeadFormat.Part("account not known", PaneHeadFormat.WARN));
        PaneHeadFormat.Part c = PaneHeadFormat.cardContext(ctx);
        if (c != null) parts.add(c);
        PaneHeadFormat.Part k = PaneHeadFormat.compactedPart(a.optJSONObject("compactions"));
        if (k != null) parts.add(k);
        return parts;
    }

    private void render(long now) {
        body.removeAllViews();
        if (!error.isEmpty()) body.addView(UiKit.text(host, error, 13, p.bad, false));
        if (data == null) return;
        body.addView(UiKit.text(host, who(data), 14, p.text, true));
        SpannableStringBuilder line = new SpannableStringBuilder();
        for (PaneHeadFormat.Part part : summary(data, now)) {
            if (line.length() > 0) line.append(" \u00b7 ");
            int from = line.length();
            line.append(part.text);
            line.setSpan(new ForegroundColorSpan(PaneHeadTone.color(p, part.tone)), from, line.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
        }
        body.addView(UiKit.text(host, line, 13, p.muted, false));
        meters(data.optJSONArray("windows"), now);
        JSONArray candidates = data.optJSONArray("candidates");
        for (int i = 0; candidates != null && i < candidates.length(); i++) {
            JSONObject c = candidates.optJSONObject(i);
            body.addView(UiKit.text(host, c.optString("label"), 13, p.text, true));
            meters(c.optJSONArray("windows"), now);
        }
        JSONObject ctx = data.optJSONObject("context");
        if (ctx != null) {
            Double pct = PaneHeadFormat.contextPercent(ctx);
            int tone = pct == null ? PaneHeadFormat.OK : PaneHeadFormat.contextTone(pct);
            body.addView(PaneHeadMeter.row(host, p, "context", pct, tone, PaneHeadFormat.contextLabel(ctx), ""));
        }
        JSONObject compactions = data.optJSONObject("compactions");
        if (compactions != null && compactions.optInt("lastHour") >= PaneHeadFormat.COMPACTED_WARN) {
            body.addView(note("Compacted " + compactions.optInt("lastHour") + " times in the last hour: the context fills back up fast, so a fresh session may serve better."));
        }
        if (!data.isNull("note") && !data.optString("note", "").isEmpty()) body.addView(note(data.optString("note")));
        long fetched = data.isNull("fetchedAt") ? 0 : data.optLong("fetchedAt", 0) * 1000;
        boolean shown = hasAny(data.optJSONArray("windows")) || candidates != null && candidates.length() > 0;
        if (fetched > 0 && now - fetched > STALE_MS && shown) body.addView(note("Quota numbers are " + PaneOrder.timeAgo(fetched, now) + " old"));
    }

    private static boolean hasAny(JSONArray a) {
        return a != null && a.length() > 0;
    }

    private TextView note(String text) {
        TextView t = UiKit.text(host, text, 13, p.muted, false);
        t.setPadding(0, UiKit.dp(host, 4), 0, 0);
        return t;
    }

    private void meters(JSONArray windows, long now) {
        for (int i = 0; windows != null && i < windows.length(); i++) {
            JSONObject w = windows.optJSONObject(i);
            double remaining = w.optDouble("remaining", 0);
            long resets = w.isNull("resetsAt") ? 0 : w.optLong("resetsAt", 0);
            String key = w.isNull("label") ? w.optString("key") : w.optString("label");
            String figure = (remaining < 10 ? String.format(java.util.Locale.ROOT, "%.1f", remaining) : String.valueOf(Math.round(remaining))) + "%";
            body.addView(PaneHeadMeter.row(host, p, key, remaining, PaneHeadFormat.quotaTone(remaining), figure, resets > 0 ? "resets in " + PaneHeadFormat.resetLabel(resets, now) : ""));
        }
    }
}
