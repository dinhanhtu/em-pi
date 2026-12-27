package us.ninosh.empi;

import android.graphics.Canvas;
import android.graphics.ColorFilter;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.PixelFormat;
import android.graphics.drawable.Drawable;

/** The web's PinIcon (a 24-unit outline of a drawing pin) drawn at the size it is given, in one colour. */
final class PaneHeadPinIcon extends Drawable {
    private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Path path = new Path();

    PaneHeadPinIcon(int color, int sizePx) {
        paint.setStyle(Paint.Style.STROKE);
        paint.setColor(color);
        paint.setStrokeCap(Paint.Cap.ROUND);
        paint.setStrokeJoin(Paint.Join.ROUND);
        path.moveTo(9, 3);
        path.lineTo(15, 3);
        path.lineTo(14, 9);
        path.lineTo(17, 12);
        path.lineTo(17, 14);
        path.lineTo(7, 14);
        path.lineTo(7, 12);
        path.lineTo(10, 9);
        path.close();
        path.moveTo(12, 14);
        path.lineTo(12, 21);
        setBounds(0, 0, sizePx, sizePx);
    }

    @Override
    public void draw(Canvas canvas) {
        float scale = getBounds().width() / 24f;
        paint.setStrokeWidth(2f); // in the 24-unit space the canvas is scaled to
        canvas.save();
        canvas.scale(scale, scale);
        canvas.drawPath(path, paint);
        canvas.restore();
    }

    @Override
    public void setAlpha(int alpha) {
        paint.setAlpha(alpha);
    }

    @Override
    public void setColorFilter(ColorFilter filter) {
        paint.setColorFilter(filter);
    }

    @Override
    public int getOpacity() {
        return PixelFormat.TRANSLUCENT;
    }

    @Override
    public int getIntrinsicWidth() {
        return getBounds().width();
    }

    @Override
    public int getIntrinsicHeight() {
        return getBounds().height();
    }
}
