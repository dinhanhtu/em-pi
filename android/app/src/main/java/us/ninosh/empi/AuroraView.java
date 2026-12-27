package us.ninosh.empi;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.RadialGradient;
import android.graphics.Shader;
import android.os.SystemClock;
import android.view.View;

/**
 * The backdrop of Aurora Glass, as the pi-dash remote draws it: three soft lights of the accent and its neighbours on the
 * colour wheel, drifting slowly over the ink. Radial gradients, not a blur, so it costs little; it redraws about
 * twenty times a second, and not at all while it is off screen.
 */
final class AuroraView extends View {
    private static final long CYCLE_MS = 46_000;
    private static final long FRAME_MS = 50;

    private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final int base;
    private final int[] lights = new int[3];
    private final Runnable tick = this::advance;

    AuroraView(Context ctx, Palette p) {
        super(ctx);
        base = p.bg;
        lights[0] = p.accent;
        lights[1] = shiftHue(p.accent, 55f);
        lights[2] = shiftHue(p.accent, -70f);
    }

    static int shiftHue(int color, float degrees) {
        float[] hsv = new float[3];
        Color.colorToHSV(color, hsv);
        hsv[0] = ((hsv[0] + degrees) % 360f + 360f) % 360f;
        return Color.HSVToColor(hsv);
    }

    private void advance() {
        invalidate();
        if (isShown()) postDelayed(tick, FRAME_MS);
    }

    @Override
    protected void onAttachedToWindow() {
        super.onAttachedToWindow();
        removeCallbacks(tick);
        if (isShown()) postDelayed(tick, FRAME_MS);
    }

    @Override
    protected void onDetachedFromWindow() {
        removeCallbacks(tick);
        super.onDetachedFromWindow();
    }

    @Override
    protected void onVisibilityChanged(View changed, int visibility) {
        super.onVisibilityChanged(changed, visibility);
        removeCallbacks(tick);
        if (visibility == VISIBLE && isAttachedToWindow()) postDelayed(tick, FRAME_MS);
    }

    @Override
    protected void onWindowVisibilityChanged(int visibility) {
        super.onWindowVisibilityChanged(visibility);
        removeCallbacks(tick);
        if (visibility == VISIBLE && isShown()) postDelayed(tick, FRAME_MS);
    }

    @Override
    protected void onDraw(Canvas c) {
        c.drawColor(base);
        float w = getWidth();
        float h = getHeight();
        double drift = (SystemClock.uptimeMillis() % CYCLE_MS) / (double) CYCLE_MS * 2 * Math.PI;
        light(c, lights[0], (float) (w * (0.25 + 0.18 * Math.cos(drift))), (float) (h * (0.18 + 0.08 * Math.sin(drift))), w * 0.95f, 0.50f);
        light(c, lights[1], (float) (w * (0.85 + 0.10 * Math.sin(drift * 2))), (float) (h * (0.50 + 0.12 * Math.cos(drift))), w * 0.85f, 0.26f);
        light(c, lights[2], (float) (w * (0.15 + 0.12 * Math.cos(drift * 3))), (float) (h * (0.88 + 0.06 * Math.sin(drift * 2))), w * 0.90f, 0.30f);
    }

    private void light(Canvas c, int color, float x, float y, float radius, float alpha) {
        int from = Color.argb(Math.round(alpha * 255), Color.red(color), Color.green(color), Color.blue(color));
        paint.setShader(new RadialGradient(x, y, radius, from, Color.TRANSPARENT, Shader.TileMode.CLAMP));
        c.drawCircle(x, y, radius, paint);
    }
}
