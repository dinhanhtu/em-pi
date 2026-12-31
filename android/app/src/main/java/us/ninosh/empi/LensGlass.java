package us.ninosh.empi;

import android.graphics.BlurMaskFilter;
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

/** What the lens wears, matching the web lens: a bright rim and blue ring with a soft glow inside them, a curved sheen over the right side, and a glint on the top and bottom edge, as a pane of glass. */
final class LensGlass extends Drawable {
    // The web lens's blue glass: the same colours as `.lens-pill::before` and `::after` in lens.css.
    private static final int SHEEN_FROM = 0x42_96B9FF;
    private static final int SHEEN_TO = 0x0A_96B9FF;
    private static final int GLOW = 0x61_82AAFF;
    private static final int RING = 0x47_6E96E6;
    private static final int RIM = 0xD9_FFFFFF;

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

        // The sheen: the left edge of a big ellipse sweeping across, lighter at its edge. The gradient runs at 100 degrees
        // across the ellipse's box, as the web lens's CSS does.
        RectF sweep = new RectF(w * 0.42f, -h * 0.7f, w * 0.42f + w * 1.3f, -h * 0.7f + h * 2.8f);
        double angle = Math.toRadians(100);
        float dx = (float) Math.sin(angle);
        float dy = (float) -Math.cos(angle);
        float half = (Math.abs(sweep.width() * dx) + Math.abs(sweep.height() * dy)) / 2f;
        paint.setStyle(Paint.Style.FILL);
        paint.setShader(new LinearGradient(sweep.centerX() - dx * half, sweep.centerY() - dy * half, sweep.centerX() + dx * half, sweep.centerY() + dy * half, SHEEN_FROM, SHEEN_TO, Shader.TileMode.CLAMP));
        // Blurred, so the ellipse's curved edge grades into the glass instead of drawing a line across the lens.
        paint.setMaskFilter(new BlurMaskFilter(26 * density, BlurMaskFilter.Blur.NORMAL));
        c.drawOval(sweep, paint);
        paint.setMaskFilter(null);
        paint.setShader(null);

        // The glow inside the rim: the blurred shadow of everything outside the pane, falling inward over 18 dp.
        Path outside = new Path();
        float reach = 40 * density;
        outside.addRect(r.left - reach, r.top - reach, r.right + reach, r.bottom + reach, Path.Direction.CW);
        outside.addRoundRect(r, radius, radius, Path.Direction.CW);
        outside.setFillType(Path.FillType.EVEN_ODD);
        paint.setStyle(Paint.Style.FILL);
        paint.setColor(GLOW);
        paint.setMaskFilter(new BlurMaskFilter(15 * density, BlurMaskFilter.Blur.NORMAL));
        c.drawPath(outside, paint);
        paint.setMaskFilter(null);

        // Then a 2 dp blue ring and the 1 dp bright rim over its outer half.
        paint.setStyle(Paint.Style.STROKE);
        float ring = 2 * density;
        paint.setStrokeWidth(ring);
        paint.setColor(RING);
        c.drawRoundRect(new RectF(r.left + ring / 2, r.top + ring / 2, r.right - ring / 2, r.bottom - ring / 2), radius - ring / 2, radius - ring / 2, paint);
        float rim = density;
        paint.setStrokeWidth(rim);
        paint.setColor(RIM);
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
