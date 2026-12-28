package us.ninosh.empi;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.RectF;
import android.view.View;

/** One step's bar on the run's time line: a track, and where the step ran along it, in percent of the run (web `.tl-track`). */
final class TrackBar extends View {
    private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final RectF rect = new RectF();
    private final int track;
    private final int bar;
    private final double left;
    private final double width;

    TrackBar(Context ctx, int track, int bar, double left, double width) {
        super(ctx);
        this.track = track;
        this.bar = bar;
        this.left = left;
        this.width = width;
    }

    @Override
    protected void onDraw(Canvas c) {
        float r = getHeight() / 2f;
        rect.set(0, 0, getWidth(), getHeight());
        paint.setColor(track);
        c.drawRoundRect(rect, r, r, paint);
        rect.set((float) (getWidth() * left / 100), 0, (float) (getWidth() * (left + width) / 100), getHeight());
        paint.setColor(bar);
        c.drawRoundRect(rect, r, r, paint);
    }
}
