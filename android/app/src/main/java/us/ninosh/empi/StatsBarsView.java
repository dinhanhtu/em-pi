package us.ninosh.empi;

import android.app.Activity;
import android.graphics.Canvas;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Shader;
import android.graphics.RectF;
import android.view.MotionEvent;
import android.view.View;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.util.List;
import java.util.function.Consumer;
import java.util.function.DoubleFunction;

/**
 * The spend over time as bars (web StatsBars). A tap on a bar names its bucket in the caption, a tap on it again lets
 * go, and a drag along the plot follows the finger, for 30 days of bars too narrow to land on one by one.
 */
final class StatsBarsView extends LinearLayout {
    private final Plot plot;
    private final List<StatsReport.Point> series;
    private final boolean byCost;
    private final DoubleFunction<String> show;
    private final TextView pick;
    private String picked;
    private final Consumer<String> onPick;

    /** `picked` is a bucket label kept across reads: a label that is gone from the new range simply selects nothing. */
    StatsBarsView(Activity host, Palette p, List<StatsReport.Point> series, boolean byCost, DoubleFunction<String> show, String picked, Consumer<String> onPick) {
        super(host);
        setOrientation(VERTICAL);
        this.series = series;
        this.byCost = byCost;
        this.show = show;
        this.picked = picked;
        this.onPick = onPick;
        plot = new Plot(host, p);
        addView(plot, new LayoutParams(LayoutParams.MATCH_PARENT, UiKit.dp(host, 110)));
        LinearLayout caption = UiKit.row(host);
        caption.addView(UiKit.text(host, series.get(0).label, 12, p.muted, false));
        pick = UiKit.text(host, "", 12, p.text, true);
        pick.setGravity(android.view.Gravity.CENTER);
        caption.addView(pick, new LayoutParams(0, LayoutParams.WRAP_CONTENT, 1f));
        caption.addView(UiKit.text(host, series.get(series.size() - 1).label, 12, p.muted, false));
        addView(caption, UiKit.wide(host, 4));
        setContentDescription((byCost ? "Cost" : "Tokens") + " over time");
        caption();
    }

    private int pickedAt() {
        for (int i = 0; picked != null && i < series.size(); i++) if (series.get(i).label.equals(picked)) return i;
        return -1;
    }

    private void caption() {
        int at = pickedAt();
        StatsReport.Point on = at < 0 ? null : series.get(at);
        pick.setText(on == null ? StatsLogic.peakLabel(series, byCost, show) : StatsLogic.barDetail(on.label, show.apply(on.value(byCost)), on.requests));
    }

    private void choose(int at) {
        String label = at < 0 ? null : series.get(at).label;
        if (java.util.Objects.equals(label, picked)) return;
        picked = label;
        onPick.accept(label);
        caption();
        plot.invalidate();
    }

    private final class Plot extends View {
        private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final Palette p;
        private final RectF box = new RectF();
        private int from = -1;
        private boolean dragged;

        Plot(Activity host, Palette p) {
            super(host);
            this.p = p;
        }

        @Override
        protected void onDraw(Canvas c) {
            double max = 0.0001;
            for (StatsReport.Point s : series) max = Math.max(max, s.value(byCost));
            float slot = (float) getWidth() / series.size();
            float gap = Math.min(UiKit.dp(getContext(), 3), slot / 4);
            int on = pickedAt();
            for (int i = 0; i < series.size(); i++) {
                float h = (float) Math.max(0.03, series.get(i).value(byCost) / max) * getHeight();
                box.set(i * slot + gap / 2, getHeight() - h, (i + 1) * slot - gap / 2, getHeight());
                if (p.k > 0) {
                    // lime at the top fading to teal, as the pills do; the picked bar is full strength
                    paint.setShader(new LinearGradient(0, box.top, 0, box.bottom,
                        i == on ? p.accent : p.wash(p.accent, 0.8f), i == on ? 0xFF62CDBE : p.wash(0xFF62CDBE, 0.4f), Shader.TileMode.CLAMP));
                } else {
                    paint.setShader(null);
                    paint.setColor(i == on ? p.accent : p.wash(p.accent, 0.55f));
                }
                float r = UiKit.dp(getContext(), 5);
                c.drawRoundRect(box, r, r, paint);
            }
        }

        @Override
        public boolean onTouchEvent(MotionEvent e) {
            int at = StatsLogic.barAt(e.getX(), 0, getWidth(), series.size());
            switch (e.getActionMasked()) {
                case MotionEvent.ACTION_DOWN:
                    from = at;
                    dragged = false;
                    return true;
                case MotionEvent.ACTION_MOVE:
                    if (at != from) dragged = true;
                    if (dragged) {
                        // the plot sits in a scrolling page: once the finger reads along the bars the page must not take the gesture
                        getParent().requestDisallowInterceptTouchEvent(true);
                        choose(at);
                    }
                    return true;
                case MotionEvent.ACTION_UP:
                    if (!dragged) choose(at == pickedAt() ? -1 : at);
                    return true;
                default:
                    return true;
            }
        }
    }
}
