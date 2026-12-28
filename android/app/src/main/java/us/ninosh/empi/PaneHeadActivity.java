package us.ninosh.empi;

import android.app.Activity;
import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.RectF;
import android.graphics.Typeface;
import android.text.SpannableStringBuilder;
import android.text.Spanned;
import android.text.style.StyleSpan;
import android.view.View;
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
        root.addView(line);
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
        if (showTrack && tool != null) {
            SpannableStringBuilder s = new SpannableStringBuilder(tool.optString("name"));
            s.setSpan(new StyleSpan(Typeface.BOLD), 0, s.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
            line.setText(s.append(' ').append(tool.optString("text")));
        } else {
            line.setText(showTrack ? summary : "");
        }
        line.setVisibility(line.getText().length() == 0 ? View.GONE : View.VISIBLE);
        jobs.removeAllViews();
        for (int i = 0; jobList != null && i < jobList.length(); i++) addJob(jobList.optJSONObject(i));
        subs.removeAllViews();
        if (anySubs) addSubs(subList, pane.agent == null ? "agent" : pane.agent);
    }

    private void addJob(JSONObject job) {
        boolean counted = !job.isNull("done") && job.optDouble("total", 0) > 0;
        String meta = (counted ? job.optInt("done") + "/" + job.optInt("total") : "") + (counted && !job.optString("elapsed").isEmpty() ? " \u00b7 " : "") + job.optString("elapsed");
        SpannableStringBuilder s = new SpannableStringBuilder(job.optString("kind"));
        s.setSpan(new StyleSpan(Typeface.BOLD), 0, s.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
        s.append("  ").append(job.optString("label"));
        if (!meta.isEmpty()) s.append("  ").append(meta);
        jobs.addView(UiKit.text(host, s, 13, p.muted, false), UiKit.wide(host, 4));
        if (counted) jobs.addView(PaneHeadMeter.row(host, p, "", Math.min(100, job.optDouble("done") / job.optDouble("total") * 100), PaneHeadFormat.OK, "", ""));
    }

    private void addSubs(JSONArray list, String agent) {
        List<PaneHeadBars.Sub> rows = PaneHeadBars.subRows(list);
        int going = 0;
        for (PaneHeadBars.Sub r : rows) if (r.working) going++;
        SpannableStringBuilder cap = new SpannableStringBuilder(agent);
        cap.setSpan(new StyleSpan(Typeface.BOLD), 0, cap.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
        cap.append(" spawned ").append(String.valueOf(rows.size())).append(rows.size() == 1 ? " sub-agent" : " sub-agents");
        if (going > 0) cap.append(" \u00b7 ").append(String.valueOf(going)).append(" working");
        subs.addView(UiKit.text(host, cap, 13, p.muted, false), UiKit.wide(host, 6));
        for (int i = 0; i < rows.size() && i < PaneHeadBars.SHOWN; i++) {
            PaneHeadBars.Sub r = rows.get(i);
            TextView t = UiKit.text(host, (r.working ? "\u25cf " : "\u25cb ") + r.name, 13, r.working ? p.state("working") : p.muted, false);
            t.setPadding(UiKit.dp(host, 14f * r.depth), 0, 0, 0);
            t.setContentDescription((r.working ? "working " : "finished ") + r.name);
            subs.addView(t);
        }
        if (rows.size() > PaneHeadBars.SHOWN) subs.addView(UiKit.text(host, "+" + (rows.size() - PaneHeadBars.SHOWN) + " more", 13, p.muted, false));
    }

    /** The half-hour track: one rounded bar per run, the newest outlined while its status is still the pane's. */
    private final class Track extends View {
        private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        private List<PaneHeadBars.Bar> bars = java.util.Collections.emptyList();
        private String status = "";

        Track(Context ctx) {
            super(ctx);
        }

        void set(List<PaneHeadBars.Bar> next, String paneStatus) {
            bars = next;
            status = paneStatus;
            invalidate();
        }

        @Override
        protected void onDraw(Canvas canvas) {
            float w = getWidth();
            float h = getHeight();
            float r = h / 2f;
            paint.setStyle(Paint.Style.FILL);
            paint.setColor(p.border);
            canvas.drawRoundRect(new RectF(0, 0, w, h), r, r, paint);
            for (int i = 0; i < bars.size(); i++) {
                PaneHeadBars.Bar b = bars.get(i);
                boolean idle = "idle".equals(b.status);
                paint.setStyle(Paint.Style.FILL);
                paint.setColor(idle ? Palette.mix(p.state("idle"), p.surface, 0.45f) : p.state(b.status));
                RectF rect = new RectF((float) (b.left / 100 * w), 0, (float) ((b.left + b.width) / 100 * w), h);
                canvas.drawRoundRect(rect, r, r, paint);
                if (i == bars.size() - 1 && b.status.equals(status) && !idle) {
                    paint.setStyle(Paint.Style.STROKE);
                    paint.setStrokeWidth(UiKit.dp(host, 1));
                    paint.setColor(p.text);
                    canvas.drawRoundRect(rect, r, r, paint);
                }
            }
        }
    }
}
