package us.ninosh.empi;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.LinearGradient;
import android.graphics.Matrix;
import android.graphics.Paint;
import android.graphics.PorterDuff;
import android.graphics.PorterDuffColorFilter;
import android.graphics.RadialGradient;
import android.graphics.Shader;
import android.os.SystemClock;
import android.view.View;

/**
 * The backdrop of Aurora Glass, as the pi-dash remote draws it: a soft tinted diagonal gradient beneath three luminous lights
 * drifting slowly over the ink. Each light uses a multi-stop white-to-clear radial gradient made once, moved and scaled with
 * a matrix and tinted by a colour filter, so a still frame allocates nothing; the soft falloff creates a frosted-glass glow.
 * {@link #setTheme} fades the ground and the three lights to a new look ({@link ThemeSpec#aurora}) over 900 ms.
 * It redraws about thirty times a second, and not at all while it is off screen.
 */
final class AuroraView extends View {
    private static final long CYCLE_MS = 46_000;
    private static final long FRAME_MS = 33;
    private static final long FADE_MS = 900;
    /** Peak opacity of the three lights in the dark look; a {@link ThemeSpec} brings its own. */
    static final float[] ALPHA = {0.58f, 0.38f, 0.42f};

    private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint basePaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final RadialGradient[] shaders = new RadialGradient[3];
    /** Ink and the three lights: where the fade started, where it ends, and what is on screen now. */
    private final int[] from = new int[4];
    private final int[] to = new int[4];
    private final int[] now = new int[4];
    private final int[] tinted = new int[3];
    private final PorterDuffColorFilter[] filters = new PorterDuffColorFilter[3];
    private LinearGradient baseGrad;
    private int baseW, baseH, baseC0, baseC1, baseC2;
    private long fadeStart;
    private boolean themed;
    private final Matrix matrix = new Matrix();
    private final Runnable tick = this::advance;

    /** Starts on the Panes look in clear weather until {@link #setTheme} says otherwise; `alpha` is the peak opacity of each light. */
    AuroraView(Context ctx, float[] alpha) {
        super(ctx);
        for (int i = 0; i < 3; i++) {
            float a = Math.max(0f, Math.min(1f, alpha[i]));
            int peak = Color.argb(Math.round(a * 255), 255, 255, 255);
            int mid = Color.argb(Math.round(a * 0.52f * 255), 255, 255, 255);
            int halo = Color.argb(Math.round(a * 0.16f * 255), 255, 255, 255);
            shaders[i] = new RadialGradient(
                0f, 0f, 1f,
                new int[] {peak, mid, halo, 0x00FFFFFF},
                new float[] {0f, 0.34f, 0.68f, 1f},
                Shader.TileMode.CLAMP
            );
        }
        setTheme(WadaVol2.look(BottomDock.PANES, WadaVol2.CLEAR));
    }

    /**
     * Fades to a look: {base, accent, glow2, glow3}, see {@link WadaVol2#look}. A look equal to the one being faded to
     * changes nothing, and one that arrives mid-fade fades on from the colours then on screen.
     */
    void setTheme(int[] look) {
        if (themed && java.util.Arrays.equals(look, to)) return;
        if (!themed) {
            System.arraycopy(look, 0, now, 0, 4);
            System.arraycopy(look, 0, from, 0, 4);
            fadeStart = 0;
        } else {
            System.arraycopy(now, 0, from, 0, 4);
            fadeStart = SystemClock.uptimeMillis();
        }
        System.arraycopy(look, 0, to, 0, 4);
        themed = true;
        invalidate();
    }

    private void fade() {
        float t = fadeStart == 0 ? 1f : Math.min(1f, (SystemClock.uptimeMillis() - fadeStart) / (float) FADE_MS);
        float e = t * t * (3f - 2f * t);
        for (int i = 0; i < 4; i++) now[i] = lerp(from[i], to[i], e);
    }

    /** The colour `t` of the way from `a` to `b`, alpha included, so a translucent colour fades without turning opaque. */
    static int lerp(int a, int b, float t) {
        return channel(a, b, t, 24) | channel(a, b, t, 16) | channel(a, b, t, 8) | channel(a, b, t, 0);
    }

    private static int channel(int a, int b, float t, int shift) {
        int from = (a >>> shift) & 0xFF;
        int to = (b >>> shift) & 0xFF;
        return Math.round(from + (to - from) * t) << shift;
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
        fade();
        int w = getWidth();
        int h = getHeight();
        // Soft diagonal wash blending the ground toward the primary and tertiary lights so open areas never feel flat.
        int c0 = Palette.mix(now[1], now[0], 0.16f) | 0xFF000000;
        int c1 = now[0] | 0xFF000000;
        int c2 = Palette.mix(now[3], now[0], 0.14f) | 0xFF000000;
        if (baseGrad == null || w != baseW || h != baseH || c0 != baseC0 || c1 != baseC1 || c2 != baseC2) {
            baseW = w;
            baseH = h;
            baseC0 = c0;
            baseC1 = c1;
            baseC2 = c2;
            baseGrad = new LinearGradient(0f, 0f, w, h, new int[] {c0, c1, c2}, new float[] {0f, 0.5f, 1f}, Shader.TileMode.CLAMP);
            basePaint.setShader(baseGrad);
        }
        c.drawRect(0f, 0f, w, h, basePaint);
        double drift = (SystemClock.uptimeMillis() % CYCLE_MS) / (double) CYCLE_MS * 2 * Math.PI;
        light(c, 0, (float) (w * (0.24 + 0.18 * Math.cos(drift))), (float) (h * (0.14 + 0.08 * Math.sin(drift))), w * 1.05f);
        light(c, 1, (float) (w * (0.86 + 0.10 * Math.sin(drift * 2))), (float) (h * (0.46 + 0.12 * Math.cos(drift))), w * 0.92f);
        light(c, 2, (float) (w * (0.18 + 0.12 * Math.cos(drift * 3))), (float) (h * (0.86 + 0.06 * Math.sin(drift * 2))), w * 0.98f);
    }

    private void light(Canvas c, int i, float x, float y, float radius) {
        matrix.setScale(radius, radius);
        matrix.postTranslate(x, y);
        shaders[i].setLocalMatrix(matrix);
        paint.setShader(shaders[i]);
        if (filters[i] == null || tinted[i] != now[i + 1]) {
            tinted[i] = now[i + 1];
            filters[i] = new PorterDuffColorFilter(tinted[i], PorterDuff.Mode.SRC_IN);
        }
        paint.setColorFilter(filters[i]);
        c.drawCircle(x, y, radius, paint);
    }
}
