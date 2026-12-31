package us.ninosh.empi;

import android.graphics.Canvas;
import android.graphics.ColorFilter;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.PixelFormat;
import android.graphics.RadialGradient;
import android.graphics.RectF;
import android.graphics.Shader;
import android.graphics.drawable.Drawable;

/** What the magnifier's window wears: a bright rim with a soft glow inside it, a curved sheen over the right side, and a glint on the top and bottom edge, as a pane of glass. */
final class LensGlass extends Drawable {
    private final float density;
    private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);

    LensGlass(float density) {
        this.density = density;
    }

    @Override
    public void draw(Canvas c) {
        RectF r = new RectF(getBounds());
        float w = r.width();
        float h = r.height();
        float radius = h / 2f;
        int save = c.save();
        Path pane = new Path();
        pane.addRoundRect(r, radius, radius, Path.Direction.CW);
        c.clipPath(pane);

        // The sheen: the left edge of a big ellipse sweeping across, lighter at its edge.
        RectF sweep = new RectF(w * 0.42f, -h * 0.7f, w * 0.42f + w * 1.3f, -h * 0.7f + h * 2.8f);
        paint.setStyle(Paint.Style.FILL);
        paint.setShader(new LinearGradient(sweep.left, 0, sweep.left + w * 0.5f, h, 0x33FFFFFF, 0x08FFFFFF, Shader.TileMode.CLAMP));
        c.drawOval(sweep, paint);

        // The glow inside the rim, then the rim itself.
        paint.setShader(null);
        paint.setStyle(Paint.Style.STROKE);
        float glow = 14 * density;
        paint.setStrokeWidth(glow);
        paint.setColor(0x24FFFFFF);
        c.drawRoundRect(new RectF(r.left + glow / 2, r.top + glow / 2, r.right - glow / 2, r.bottom - glow / 2), radius - glow / 2, radius - glow / 2, paint);
        float rim = Math.max(1f, density);
        paint.setStrokeWidth(rim);
        paint.setColor(0x99FFFFFF);
        c.drawRoundRect(new RectF(r.left + rim / 2, r.top + rim / 2, r.right - rim / 2, r.bottom - rim / 2), radius - rim / 2, radius - rim / 2, paint);

        // The glints sit on the edge, stretched along it.
        glint(c, w * 0.38f, 0, density);
        glint(c, w * 0.72f, h, density);
        c.restoreToCount(save);
    }

    private void glint(Canvas c, float x, float y, float d) {
        float rx = 34 * d;
        float ry = 3 * d;
        int save = c.save();
        c.translate(x, y);
        c.scale(1f, ry / rx);
        paint.setStyle(Paint.Style.FILL);
        paint.setShader(new RadialGradient(0, 0, rx, 0xF2FFFFFF, 0x00FFFFFF, Shader.TileMode.CLAMP));
        c.drawCircle(0, 0, rx, paint);
        paint.setShader(null);
        c.restoreToCount(save);
    }

    @Override
    public void setAlpha(int alpha) {}

    @Override
    public void setColorFilter(ColorFilter filter) {}

    @Override
    public int getOpacity() {
        return PixelFormat.TRANSLUCENT;
    }
}
