package us.ninosh.empi;

import android.animation.ValueAnimator;
import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.view.View;
import android.view.animation.DecelerateInterpolator;
import android.view.animation.LinearInterpolator;

/** The two small moving parts of a pane card's activity block: a sub-agent's dot and a job's progress bar (web activity.css). */
final class PaneHeadMotion {
    private PaneHeadMotion() {}

    /** Loops 0..1 while the view is on screen; still when the device has animations off. Subclasses draw from {@link #phase}. */
    private abstract static class Looping extends View {
        float phase;
        private ValueAnimator loop;
        private final long ms;
        private final boolean ease;

        Looping(Context ctx, long ms, boolean ease) {
            super(ctx);
            this.ms = ms;
            this.ease = ease;
        }

        abstract boolean moving();

        @Override
        protected void onAttachedToWindow() {
            super.onAttachedToWindow();
            if (!moving() || !ValueAnimator.areAnimatorsEnabled()) return;
            loop = ValueAnimator.ofFloat(0f, 1f);
            loop.setDuration(ms);
            loop.setInterpolator(ease ? new DecelerateInterpolator() : new LinearInterpolator());
            loop.setRepeatCount(ValueAnimator.INFINITE);
            loop.addUpdateListener(a -> {
                phase = (float) a.getAnimatedValue();
                invalidate();
            });
            loop.start();
        }

        @Override
        protected void onDetachedFromWindow() {
            if (loop != null) loop.cancel();
            loop = null;
            phase = 0f;
            super.onDetachedFromWindow();
        }
    }

    /** The ring a working sub-agent's dot sends out every 1.4s (act-ring); a finished one is a faint still dot. */
    static final class SubDot extends Looping {
        private static final float DOT = 3.5f;
        private static final float SPREAD = 5f;
        private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final int color;
        private final boolean working;
        private final float density;

        SubDot(Context ctx, int color, boolean working) {
            super(ctx, 1400, true);
            this.color = color;
            this.working = working;
            density = ctx.getResources().getDisplayMetrics().density;
        }

        static int size(Context ctx) {
            return UiKit.dp(ctx, 2 * (DOT + SPREAD));
        }

        @Override
        boolean moving() {
            return working;
        }

        @Override
        protected void onDraw(Canvas canvas) {
            float cx = getWidth() / 2f;
            float cy = getHeight() / 2f;
            paint.setColor(color);
            if (working && phase > 0f) {
                paint.setAlpha(Math.round(255 * (1f - phase)));
                canvas.drawCircle(cx, cy, (DOT + SPREAD * phase) * density, paint);
            }
            paint.setColor(color);
            paint.setAlpha(working ? 255 : 128);
            canvas.drawCircle(cx, cy, DOT * density, paint);
        }
    }

    /** A job's progress bar: the done share filled, with light diagonal stripes sliding along it every 0.9s (act-stripes). */
    static final class StripeBar extends Looping {
        private static final float PERIOD = 17f;
        private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final Path stripe = new Path();
        private final Path clip = new Path();
        private final int track;
        private final int fill;
        private final double percent;
        private final float density;

        StripeBar(Context ctx, int track, int fill, double percent) {
            super(ctx, 900, false);
            this.track = track;
            this.fill = fill;
            this.percent = percent;
            density = ctx.getResources().getDisplayMetrics().density;
        }

        @Override
        boolean moving() {
            return percent > 0;
        }

        @Override
        protected void onDraw(Canvas canvas) {
            float w = getWidth();
            float h = getHeight();
            float r = h / 2f;
            paint.setStyle(Paint.Style.FILL);
            paint.setColor(track);
            canvas.drawRoundRect(new RectF(0, 0, w, h), r, r, paint);
            float done = (float) (Math.max(2, Math.min(100, percent)) / 100 * w);
            RectF bar = new RectF(0, 0, done, h);
            paint.setColor(fill);
            canvas.drawRoundRect(bar, r, r, paint);
            if (done < h) return;
            int save = canvas.save();
            clip.reset();
            clip.addRoundRect(bar, r, r, Path.Direction.CW);
            canvas.clipPath(clip);
            paint.setColor(0x47FFFFFF);
            float period = PERIOD * density;
            float run = period * 6f / 12f;
            for (float x = -h - period + phase * period; x < done; x += period) {
                stripe.reset();
                stripe.moveTo(x, 0);
                stripe.lineTo(x + run, 0);
                stripe.lineTo(x + run + h, h);
                stripe.lineTo(x + h, h);
                stripe.close();
                canvas.drawPath(stripe, paint);
            }
            canvas.restoreToCount(save);
        }
    }
}
