package us.ninosh.empi;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Shader;
import android.widget.LinearLayout;

/** A column that can be cut to a few lines with a fade into the card, which is how a long reply folds. */
final class PaneReplyClip extends LinearLayout {
    private final int fade;
    private final Paint paint = new Paint();
    private final int fadeHeight;
    private int limit;
    private boolean cut;

    PaneReplyClip(Context ctx, int cardColor) {
        super(ctx);
        setOrientation(VERTICAL);
        fade = cardColor;
        fadeHeight = UiKit.dp(ctx, 28);
    }

    /** 0 shows everything. */
    void limit(int px) {
        if (limit == px) return;
        limit = px;
        requestLayout();
    }

    @Override
    protected void onMeasure(int w, int h) {
        super.onMeasure(w, h);
        cut = limit > 0 && getMeasuredHeight() > limit;
        if (cut) setMeasuredDimension(getMeasuredWidth(), limit);
    }

    @Override
    protected void dispatchDraw(Canvas c) {
        super.dispatchDraw(c);
        if (!cut) return;
        int top = getHeight() - fadeHeight;
        paint.setShader(new LinearGradient(0, top, 0, getHeight(), fade & 0x00ffffff, fade, Shader.TileMode.CLAMP));
        c.drawRect(0, top, getWidth(), getHeight(), paint);
    }
}
