package us.ninosh.empi;

import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.ColorFilter;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.PixelFormat;
import android.graphics.Rect;
import android.graphics.RectF;
import android.graphics.Shader;
import android.graphics.drawable.Drawable;

/**
 * The light on a frosted glass card or pill, painted over its content as a foreground (it takes no room, so nothing moves):
 * a subtle frost wash fading down from the top edge, and a crisp specular hairline rim that catches the light along the top
 * and bottom edges while softening on the sides (like iOS/liquid frosted glass). `strength` scales both, so a card with a
 * warning border gets a quieter rim.
 */
final class GlassSheen extends Drawable {
    private final float radius;
    private final float rimWidth;
    private final float strength;
    private final float washAlpha;
    private final float rimAlpha;
    private final Paint sheen = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint rim = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final RectF box = new RectF();

    GlassSheen(float radiusPx, float rimWidthPx, float strength) {
        this(radiusPx, rimWidthPx, strength, 0.14f, 0.56f);
    }

    /** The refined frosted glass sheen for theme variants: luminous top/bottom edges with a gentle veil. */
    static GlassSheen soft(float radiusPx, float rimWidthPx, float strength) {
        return new GlassSheen(radiusPx, rimWidthPx, strength, 0.08f, 0.36f);
    }

    private GlassSheen(float radiusPx, float rimWidthPx, float strength, float washAlpha, float rimAlpha) {
        this.washAlpha = washAlpha;
        this.rimAlpha = rimAlpha;
        this.radius = radiusPx;
        this.rimWidth = rimWidthPx;
        this.strength = strength;
        rim.setStyle(Paint.Style.STROKE);
        rim.setStrokeWidth(rimWidthPx);
    }

    private static int white(float alpha) {
        return Color.argb(Math.round(Math.max(0f, Math.min(1f, alpha)) * 255), 255, 255, 255);
    }

    @Override
    protected void onBoundsChange(Rect b) {
        // Subtle frosted mist fading from the top edge and a gentle lower bounce.
        float h = Math.max(1f, b.height());
        sheen.setShader(new LinearGradient(
            0, b.top, 0, b.bottom,
            new int[] {white(washAlpha * strength), white(washAlpha * 0.25f * strength), white(0f), white(washAlpha * 0.18f * strength)},
            new float[] {0f, Math.min(0.32f, (radius * 2.5f) / h), 0.72f, 1f},
            Shader.TileMode.CLAMP
        ));
        // Liquid-glass specular rim: crisp white at the top edge, soft translucent sides, bright catch-light at the bottom.
        rim.setShader(new LinearGradient(
            0, b.top, 0, b.bottom,
            new int[] {
                white(rimAlpha * strength),
                white(rimAlpha * 0.22f * strength),
                white(rimAlpha * 0.14f * strength),
                white(rimAlpha * 0.58f * strength)
            },
            new float[] {0f, 0.28f, 0.72f, 1f},
            Shader.TileMode.CLAMP
        ));
        float inset = rimWidth / 2f;
        box.set(b.left + inset, b.top + inset, b.right - inset, b.bottom - inset);
    }

    @Override
    public void draw(Canvas c) {
        Rect b = getBounds();
        if (b.isEmpty()) return;
        c.drawRoundRect(box, radius, radius, sheen);
        c.drawRoundRect(box, Math.max(0f, radius - rimWidth / 2f), Math.max(0f, radius - rimWidth / 2f), rim);
    }

    @Override
    public void setAlpha(int alpha) {
        sheen.setAlpha(alpha);
        rim.setAlpha(alpha);
    }

    @Override
    public void setColorFilter(ColorFilter filter) {
    }

    @Override
    public int getOpacity() {
        return PixelFormat.TRANSLUCENT;
    }
}
