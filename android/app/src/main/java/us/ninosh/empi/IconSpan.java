package us.ninosh.empi;

import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.drawable.Drawable;
import android.text.style.ImageSpan;

/** A picture drawn level with the middle of its line, so an icon-only button shows it centred. */
final class IconSpan extends ImageSpan {
    IconSpan(Drawable d) {
        super(d, ALIGN_BOTTOM);
    }

    @Override
    public void draw(Canvas canvas, CharSequence text, int start, int end, float x, int top, int y, int bottom, Paint paint) {
        Drawable d = getDrawable();
        canvas.save();
        canvas.translate(x, top + (bottom - top - d.getBounds().height()) / 2f);
        d.draw(canvas);
        canvas.restore();
    }
}
