package us.ninosh.empi;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Matrix;
import android.graphics.Paint;
import android.graphics.RadialGradient;
import android.graphics.RenderEffect;
import android.graphics.Shader;
import android.os.Build;
import android.os.SystemClock;
import android.view.View;

/**
 * The backdrop of Aurora Glass, as the pi-dash remote draws it: three soft lights of the accent and its neighbours on the
 * colour wheel, drifting slowly over the ink. Each light is one unit radial gradient made once and moved and scaled with a
 * matrix, so a frame allocates nothing; on Android 12 and later the view is also blurred so the lights melt into one mesh.
 * It redraws about thirty times a second, and not at all while it is off screen.
 */
final class AuroraView extends View {
    private static final long CYCLE_MS = 46_000;
    private static final long FRAME_MS = 33;
    private static final float[] ALPHA = {0.50f, 0.26f, 0.30f};

    private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final int base;
    private final RadialGradient[] shaders = new RadialGradient[3];
    private final Matrix matrix = new Matrix();
    private final Runnable tick = this::advance;

    AuroraView(Context ctx, Palette p) {
        super(ctx);
        base = p.bg;
        int[] lights = {p.accent, shiftHue(p.accent, 55f), shiftHue(p.accent, -70f)};
        for (int i = 0; i < 3; i++) {
            int c = lights[i];
            int from = Color.argb(Math.round(ALPHA[i] * 255), Color.red(c), Color.green(c), Color.blue(c));
            shaders[i] = new RadialGradient(0f, 0f, 1f, from, Color.TRANSPARENT, Shader.TileMode.CLAMP);
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) setRenderEffect(RenderEffect.createBlurEffect(60f, 60f, Shader.TileMode.CLAMP));
    }

    static int shiftHue(int color, float degrees) {
        float[] hsv = new float[3];
        Color.colorToHSV(color, hsv);
        hsv[0] = ((hsv[0] + degrees) % 360f + 360f) % 360f;
        return Color.HSVToColor(hsv);
    }

    private void advance() {
        invalidate();
        if (isShown()) postOnAnimationDelayed(tick, FRAME_MS);
    }

    @Override
    protected void onAttachedToWindow() {
        super.onAttachedToWindow();
        removeCallbacks(tick);
        if (isShown()) postOnAnimation(tick);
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
        if (visibility == VISIBLE && isAttachedToWindow()) postOnAnimation(tick);
    }

    @Override
    protected void onWindowVisibilityChanged(int visibility) {
        super.onWindowVisibilityChanged(visibility);
        removeCallbacks(tick);
        if (visibility == VISIBLE && isShown()) postOnAnimation(tick);
    }

    @Override
    protected void onDraw(Canvas c) {
        c.drawColor(base);
        float w = getWidth();
        float h = getHeight();
        double drift = (SystemClock.uptimeMillis() % CYCLE_MS) / (double) CYCLE_MS * 2 * Math.PI;
        light(c, 0, (float) (w * (0.25 + 0.18 * Math.cos(drift))), (float) (h * (0.18 + 0.08 * Math.sin(drift))), w * 0.95f);
        light(c, 1, (float) (w * (0.85 + 0.10 * Math.sin(drift * 2))), (float) (h * (0.50 + 0.12 * Math.cos(drift))), w * 0.85f);
        light(c, 2, (float) (w * (0.15 + 0.12 * Math.cos(drift * 3))), (float) (h * (0.88 + 0.06 * Math.sin(drift * 2))), w * 0.90f);
    }

    private void light(Canvas c, int i, float x, float y, float radius) {
        matrix.setScale(radius, radius);
        matrix.postTranslate(x, y);
        shaders[i].setLocalMatrix(matrix);
        paint.setShader(shaders[i]);
        c.drawCircle(x, y, radius, paint);
    }
}
