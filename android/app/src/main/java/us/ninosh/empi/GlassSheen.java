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
 * The light on a glass card, painted over its content as a foreground (it takes no room, so nothing moves): a white sheen
 * fading down from the top edge, and a one-pixel specular rim that is brightest at the top left and gone by the bottom right,
 * as pi-dash's Glass.kt draws it. `strength` scales both, so a card with a warning border gets a quieter rim. A theme's dark
 * variant uses {@link #soft}: the same light at about 0.05 for the wash and 0.16 for the rim, so a dark card is lit, not frosted.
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
        this(radiusPx, rimWidthPx, strength, 0.10f, 0.42f);
    }

    /** The quiet sheen of a theme's dark variant. */
    static GlassSheen soft(float radiusPx, float rimWidthPx, float strength) {
        return new GlassSheen(radiusPx, rimWidthPx, strength, 0.05f, 0.16f);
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
        // the sheen covers the top third of the card, so a tall card's text is not veiled
        float fade = Math.min(b.height() * 0.34f, radius * 4);
        sheen.setShader(new LinearGradient(0, b.top, 0, b.top + fade, white(washAlpha * strength), white(0f), Shader.TileMode.CLAMP));
        rim.setShader(new LinearGradient(b.left, b.top, b.right, b.bottom, new int[] {white(rimAlpha * strength), white(rimAlpha * 0.24f * strength), white(rimAlpha * 0.05f * strength)}, new float[] {0f, 0.45f, 1f}, Shader.TileMode.CLAMP));
        float inset = rimWidth / 2f;
        box.set(b.left + inset, b.top + inset, b.right - inset, b.bottom - inset);
    }

    @Override
    public void draw(Canvas c) {
        Rect b = getBounds();
        if (b.isEmpty()) return;
        c.drawRoundRect(box, radius, radius, sheen);
        c.drawRoundRect(box, radius - rimWidth / 2f, radius - rimWidth / 2f, rim);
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
