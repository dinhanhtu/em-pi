package us.ninosh.empi;

import android.app.Activity;
import android.content.res.Resources;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Rect;
import android.text.style.ReplacementSpan;

import java.util.List;

/** Inline `$...$` maths drawn by KaTeX in the middle of a line: the TeX stays in the text (so it copies), a span paints the picture over it. */
final class PaneInlineMath {
    private PaneInlineMath() {}

    private static Diagram.Request request(Palette p, String tex) {
        return new Diagram.Request("math", false, p.dark, p.accentText, tex);
    }

    /** The picture span for `tex` once it has been drawn; null before that (or when KaTeX cannot parse it). */
    static ReplacementSpan span(Palette p, String tex) {
        Diagram.Image img = DiagramRenderer.cached(request(p, tex));
        return img == null ? null : new Picture(img);
    }

    /** Draws the formulas in `runs` that are not drawn yet; `refresh` runs as each arrives, to rebuild the text with them. */
    static void draw(Activity host, Palette p, List<PaneReplyInline.Run> runs, Runnable refresh) {
        for (PaneReplyInline.Run r : runs) {
            if ((r.flags & PaneReplyInline.MATH) == 0 || DiagramRenderer.cached(request(p, r.text)) != null) continue;
            DiagramRenderer.draw(host, request(p, r.text), img -> {
                if (img != null && !host.isDestroyed()) refresh.run();
            });
        }
    }

    private static final class Picture extends ReplacementSpan {
        private final Diagram.Image img;
        private final float density = Resources.getSystem().getDisplayMetrics().density;

        Picture(Diagram.Image img) {
            this.img = img;
        }

        @Override
        public int getSize(Paint paint, CharSequence text, int start, int end, Paint.FontMetricsInt fm) {
            if (fm != null) {
                fm.ascent = fm.top = -Math.round((img.h - img.below) * density);
                fm.descent = fm.bottom = Math.round(img.below * density);
            }
            return Math.round(img.w * density);
        }

        @Override
        public void draw(Canvas canvas, CharSequence text, int start, int end, float x, int top, int y, int bottom, Paint paint) {
            int left = Math.round(x);
            int up = y - Math.round((img.h - img.below) * density);
            canvas.drawBitmap(img.bitmap, null, new Rect(left, up, left + Math.round(img.w * density), up + Math.round(img.h * density)), null);
        }
    }
}
