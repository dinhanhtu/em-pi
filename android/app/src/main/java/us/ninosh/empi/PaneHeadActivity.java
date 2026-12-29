package us.ninosh.empi;

import android.app.Activity;
import android.animation.ObjectAnimator;
import android.animation.ValueAnimator;
import android.content.Context;
import android.graphics.Canvas;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Shader;
import android.graphics.RectF;
import android.graphics.Typeface;
import android.text.SpannableStringBuilder;
import android.text.Spanned;
import android.text.style.ForegroundColorSpan;
import android.text.style.StyleSpan;
import android.view.View;
import android.view.animation.DecelerateInterpolator;
import android.view.animation.LinearInterpolator;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.List;

/** What an agent did in the last half hour as coloured runs, the tool it is in, its background jobs and sub-agents (web ActivityStrip.tsx). */
final class PaneHeadActivity implements PaneSection {
    private final Activity host;
    private final Palette p;
    private final LinearLayout root;
    private final Track track;
    private final TextView line;
    private final View toolDot;
    private ObjectAnimator pulser;
    private final LinearLayout toolRow;
    private final LinearLayout jobs;
    private final LinearLayout subs;
    private final boolean showSubs;

    PaneHeadActivity(Activity host, Palette p) {
        this(host, p, true);
    }

    /** Without sub-agents it is the strip a routine's question shows for the agents of its project. */
    PaneHeadActivity(Activity host, Palette p, boolean showSubs) {
        this.showSubs = showSubs;
        this.host = host;
        this.p = p;
        root = UiKit.column(host);
        track = new Track(host);
        line = UiKit.text(host, "", 13, p.muted, false);
        jobs = UiKit.column(host);
        subs = UiKit.column(host);
        root.addView(track, UiKit.lp(LinearLayout.LayoutParams.MATCH_PARENT, UiKit.dp(host, 10), 0, 0, 0, UiKit.dp(host, 4)));
        // a dot that breathes while a tool runs, like the web's .activity-tool .act-tool-name::before
        toolDot = new View(host);
        toolDot.setBackground(UiKit.shape(host, p.accentText, p.accentText, 0, 999));
        toolDot.addOnAttachStateChangeListener(new View.OnAttachStateChangeListener() {
            @Override
            public void onViewAttachedToWindow(View v) {
                pulse();
            }

            @Override
            public void onViewDetachedFromWindow(View v) {
                if (pulser != null) pulser.cancel();
                pulser = null;
            }
        });
        toolRow = UiKit.row(host);
        toolRow.setGravity(android.view.Gravity.CENTER_VERTICAL);
        toolRow.addView(toolDot, UiKit.lp(UiKit.dp(host, 6), UiKit.dp(host, 6), 0, 0, UiKit.dp(host, 6), 0));
        toolRow.addView(line, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));
        root.addView(toolRow);
        root.addView(jobs);
        root.addView(subs);
    }

    @Override
    public View view() {
        return root;
    }

    @Override
    public void update(PaneInfo pane, long now) {
        JSONArray segments = pane.raw.optJSONArray("activity");
        JSONObject tool = pane.raw.optJSONObject("tool");
        JSONArray jobList = pane.raw.optJSONArray("jobs");
        JSONArray subList = pane.raw.optJSONArray("subs");
        boolean showTrack = PaneHeadBars.worthShowing(segments, pane.raw.optBoolean("busy") && tool != null);
        boolean anyJobs = jobList != null && jobList.length() > 0;
        boolean anySubs = showSubs && subList != null && subList.length() > 0;
        root.setVisibility(showTrack || anyJobs || anySubs ? View.VISIBLE : View.GONE);
        track.setVisibility(showTrack ? View.VISIBLE : View.GONE);
        String summary = PaneHeadBars.summary(segments, now);
        track.set(PaneHeadBars.bars(segments, now), pane.status == null ? "" : pane.status);
        track.setContentDescription("Last 30 minutes: " + (summary.isEmpty() ? "nothing yet" : summary));
        toolDot.setVisibility(showTrack && tool != null ? View.VISIBLE : View.GONE);
        if (showTrack && tool != null) {
            SpannableStringBuilder s = new SpannableStringBuilder(tool.optString("name"));
            s.setSpan(new StyleSpan(Typeface.BOLD), 0, s.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
            s.setSpan(new ForegroundColorSpan(p.accentText), 0, s.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
            line.setText(s.append(' ').append(tool.optString("text")));
        } else {
            line.setText(showTrack ? coloured(summary) : "");
        }
        toolRow.setVisibility(line.getText().length() == 0 ? View.GONE : View.VISIBLE);
        pulse();
        jobs.removeAllViews();
        for (int i = 0; jobList != null && i < jobList.length(); i++) addJob(jobList.optJSONObject(i));
        subs.removeAllViews();
        if (anySubs) addSubs(subList, pane.agent == null ? "agent" : pane.agent);
    }

    /** "working 12 min, idle 8 min" with each part in its status colour, bold. */
    private CharSequence coloured(String summary) {
        SpannableStringBuilder s = new SpannableStringBuilder(summary);
        int from = 0;
        for (String part : summary.split(", ")) {
            int at = summary.indexOf(part, from);
            from = at + part.length();
            String status = PaneHeadBars.statusOf(part);
            if (status == null || part.isEmpty()) continue;
            s.setSpan(new ForegroundColorSpan(p.state(status)), at, from, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
            s.setSpan(new StyleSpan(Typeface.BOLD), at, from, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
        }
        return s;
    }

    /** The colour of a bar on the half-hour track: the pane's own status hue on a dark look, a saturated one on a light look. */
    private int barColor(String status) {
        if (p.dark) return "idle".equals(status) ? Palette.mix(p.state("idle"), p.surface, 0.45f) : p.state(status);
        if ("working".equals(status)) return 0xFF14B8A6;
        if ("idle".equals(status)) return 0xFF34D07A;
        return "attention".equals(status) ? 0xFFF59E0B : 0xFFEF4444;
    }

    /** Breathes the dot while it shows and the device allows animation; a hidden dot or a device with animations off stays still. */
    private void pulse() {
        if (toolDot.getVisibility() != View.VISIBLE || !ValueAnimator.areAnimatorsEnabled()) {
            if (pulser != null) pulser.cancel();
            pulser = null;
            toolDot.setAlpha(1f);
            return;
        }
        if (pulser != null) return;
        pulser = ObjectAnimator.ofFloat(toolDot, View.ALPHA, 1f, 0.25f);
        pulser.setDuration(600);
        pulser.setRepeatCount(ValueAnimator.INFINITE);
        pulser.setRepeatMode(ValueAnimator.REVERSE);
        pulser.start();
    }

    private void addJob(JSONObject job) {
        boolean counted = !job.isNull("done") && job.optDouble("total", 0) > 0;
        String meta = (counted ? job.optInt("done") + "/" + job.optInt("total") : "") + (counted && !job.optString("elapsed").isEmpty() ? " \u00b7 " : "") + job.optString("elapsed");
        SpannableStringBuilder s = new SpannableStringBuilder(job.optString("kind"));
        s.setSpan(new StyleSpan(Typeface.BOLD), 0, s.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
        s.setSpan(new ForegroundColorSpan(p.amber), 0, s.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
        s.append("  ").append(job.optString("label"));
        if (!meta.isEmpty()) s.append("  ").append(meta);
        jobs.addView(UiKit.text(host, s, 13, p.muted, false), UiKit.wide(host, 4));
        if (counted) jobs.addView(new PaneHeadMotion.StripeBar(host, p.border, p.state("working"), Math.min(100, job.optDouble("done") / job.optDouble("total") * 100)), UiKit.lp(LinearLayout.LayoutParams.MATCH_PARENT, UiKit.dp(host, 4), 0, UiKit.dp(host, 3), 0, UiKit.dp(host, 4)));
    }

    private void addSubs(JSONArray list, String agent) {
        List<PaneHeadBars.Sub> rows = PaneHeadBars.subRows(list);
        int going = 0;
        for (PaneHeadBars.Sub r : rows) if (r.working) going++;
        SpannableStringBuilder cap = new SpannableStringBuilder(agent);
        cap.setSpan(new StyleSpan(Typeface.BOLD), 0, cap.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
        cap.setSpan(new ForegroundColorSpan(p.agent(agent)), 0, cap.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
        cap.append(" spawned ").append(String.valueOf(rows.size())).append(rows.size() == 1 ? " sub-agent" : " sub-agents");
        if (going > 0) {
            int at = cap.length();
            cap.append(" \u00b7 ").append(String.valueOf(going)).append(" working");
            cap.setSpan(new ForegroundColorSpan(p.state("working")), at, cap.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
        }
        subs.addView(UiKit.text(host, cap, 13, p.muted, false), UiKit.wide(host, 6));
        for (int i = 0; i < rows.size() && i < PaneHeadBars.SHOWN; i++) {
            PaneHeadBars.Sub r = rows.get(i);
            TextView t = UiKit.text(host, r.name, 13, r.working ? p.state("working") : p.ok, false);
            t.setContentDescription((r.working ? "working " : "finished ") + r.name);
            int box = PaneHeadMotion.SubDot.size(host);
            LinearLayout row = UiKit.row(host);
            row.setGravity(android.view.Gravity.CENTER_VERTICAL);
            row.setPadding(UiKit.dp(host, 14f * r.depth), 0, 0, 0);
            row.addView(new PaneHeadMotion.SubDot(host, r.working ? p.state("working") : p.ok, r.working), new LinearLayout.LayoutParams(box, box));
            row.addView(t, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));
            subs.addView(row);
        }
        if (rows.size() > PaneHeadBars.SHOWN) subs.addView(UiKit.text(host, "+" + (rows.size() - PaneHeadBars.SHOWN) + " more", 13, p.muted, false));
    }

    /** The half-hour track: one rounded bar per run, the newest outlined while its status is still the pane's. */
    private final class Track extends View {
        private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        private List<PaneHeadBars.Bar> bars = java.util.Collections.emptyList();
        private List<PaneHeadBars.Bar> from = java.util.Collections.emptyList(); // where the bars glided from
        private String status = "";
        private float glide = 1f; // 0..1 from `from` to `bars`, the web's .act left/width transition (0.8s)
        private float sweep; // 0..1 across the live bar, the web's act-sweep (1.6s)
        private ValueAnimator glider;
        private ValueAnimator sweeper;

        Track(Context ctx) {
            super(ctx);
        }

        void set(List<PaneHeadBars.Bar> next, String paneStatus) {
            boolean glides = ValueAnimator.areAnimatorsEnabled() && isShown() && !bars.isEmpty() && next.size() == bars.size();
            if (glider != null) glider.cancel();
            if (glides) {
                from = shownBars();
                glide = 0f;
                glider = ValueAnimator.ofFloat(0f, 1f);
                glider.setDuration(800);
                glider.setInterpolator(new DecelerateInterpolator());
                glider.addUpdateListener(a -> {
                    glide = (float) a.getAnimatedValue();
                    invalidate();
                });
                bars = next;
                status = paneStatus;
                glider.start();
            } else {
                from = next;
                glide = 1f;
                bars = next;
                status = paneStatus;
            }
            if (liveBar() && ValueAnimator.areAnimatorsEnabled()) startSweep();
            else stopSweep();
            invalidate();
        }

        /** The newest run is the one still going while the pane is in that status. */
        private boolean liveBar() {
            if (bars.isEmpty()) return false;
            PaneHeadBars.Bar last = bars.get(bars.size() - 1);
            return last.status.equals(status) && !"idle".equals(last.status);
        }

        /** The bars as drawn right now, midway through a glide. */
        private List<PaneHeadBars.Bar> shownBars() {
            if (glide >= 1f || from.size() != bars.size()) return bars;
            List<PaneHeadBars.Bar> now = new java.util.ArrayList<>();
            for (int i = 0; i < bars.size(); i++) {
                PaneHeadBars.Bar a = from.get(i);
                PaneHeadBars.Bar b = bars.get(i);
                now.add(new PaneHeadBars.Bar(b.status, a.left + (b.left - a.left) * glide, a.width + (b.width - a.width) * glide));
            }
            return now;
        }

        private void startSweep() {
            if (sweeper != null || !isAttachedToWindow()) return;
            sweeper = ValueAnimator.ofFloat(0f, 1f);
            sweeper.setDuration(1600);
            sweeper.setInterpolator(new LinearInterpolator());
            sweeper.setRepeatCount(ValueAnimator.INFINITE);
            sweeper.addUpdateListener(a -> {
                sweep = (float) a.getAnimatedValue();
                invalidate();
            });
            sweeper.start();
        }

        private void stopSweep() {
            if (sweeper != null) sweeper.cancel();
            sweeper = null;
        }

        @Override
        protected void onAttachedToWindow() {
            super.onAttachedToWindow();
            if (liveBar() && ValueAnimator.areAnimatorsEnabled()) startSweep();
        }

        @Override
        protected void onDetachedFromWindow() {
            stopSweep();
            if (glider != null) glider.cancel();
            glide = 1f;
            super.onDetachedFromWindow();
        }

        @Override
        protected void onDraw(Canvas canvas) {
            float w = getWidth();
            float h = getHeight();
            float r = h / 2f;
            paint.setStyle(Paint.Style.FILL);
            paint.setColor(p.border);
            canvas.drawRoundRect(new RectF(0, 0, w, h), r, r, paint);
            List<PaneHeadBars.Bar> drawn = shownBars();
            for (int i = 0; i < drawn.size(); i++) {
                PaneHeadBars.Bar b = drawn.get(i);
                boolean idle = "idle".equals(b.status);
                paint.setStyle(Paint.Style.FILL);
                paint.setColor(barColor(b.status));
                RectF rect = new RectF((float) (b.left / 100 * w), 0, (float) ((b.left + b.width) / 100 * w), h);
                canvas.drawRoundRect(rect, r, r, paint);
                boolean live = i == drawn.size() - 1 && b.status.equals(status) && !idle;
                if (live && sweeper != null && rect.width() > 1) {
                    // a soft highlight 60% of the bar wide runs across it, clipped to the bar's rounded ends
                    float bw = rect.width();
                    float x0 = rect.left + (-0.32f + 1.04f * sweep) * bw;
                    paint.setShader(new LinearGradient(x0, 0, x0 + 0.6f * bw, 0, new int[] {0x00FFFFFF, 0x8CFFFFFF, 0x00FFFFFF}, null, Shader.TileMode.CLAMP));
                    int save = canvas.save();
                    android.graphics.Path clip = new android.graphics.Path();
                    clip.addRoundRect(rect, r, r, android.graphics.Path.Direction.CW);
                    canvas.clipPath(clip);
                    canvas.drawRect(rect, paint);
                    canvas.restoreToCount(save);
                    paint.setShader(null);
                }
                if (live) {
                    paint.setStyle(Paint.Style.STROKE);
                    paint.setStrokeWidth(UiKit.dp(host, 1));
                    paint.setColor(p.text);
                    canvas.drawRoundRect(rect, r, r, paint);
                }
            }
        }
    }
}
