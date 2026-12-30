package us.ninosh.empi;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Typeface;
import android.net.Uri;
import android.text.Layout;
import android.text.SpannableStringBuilder;
import android.text.Spanned;
import android.text.TextPaint;
import android.text.style.BackgroundColorSpan;
import android.text.style.ClickableSpan;
import android.text.style.ForegroundColorSpan;
import android.text.style.RelativeSizeSpan;
import android.text.style.ReplacementSpan;
import android.text.style.StyleSpan;
import android.text.style.TypefaceSpan;
import android.view.MotionEvent;
import android.view.View;
import android.widget.TextView;

import java.util.List;

/** Inline runs as styled text: bold and math in the accent colour, `code` in monospace, links that open in the browser. */
final class PaneReplySpans {
    private PaneReplySpans() {}

    static CharSequence build(List<PaneReplyInline.Run> runs, Palette p) {
        return build(runs, p, null);
    }

    /** `docs` makes the relative links of a project file (marked by DocLinks) tappable; without it they read as typed. */
    static CharSequence build(List<PaneReplyInline.Run> runs, Palette p, DocLinks.Target docs) {
        SpannableStringBuilder out = new SpannableStringBuilder();
        for (PaneReplyInline.Run r : runs) {
            int from = out.length();
            // A picture that is shown as text (not fetched) reads as its alt text, or its source when it has none.
            out.append((r.flags & PaneReplyInline.IMAGE) != 0 && r.text.isEmpty() ? r.url : r.text);
            int to = out.length();
            if (to == from) continue;
            int mode = Spanned.SPAN_EXCLUSIVE_EXCLUSIVE;
            boolean bold = (r.flags & PaneReplyInline.BOLD) != 0;
            boolean italic = (r.flags & PaneReplyInline.ITALIC) != 0 || (r.flags & PaneReplyInline.MATH) != 0;
            if (bold || italic) out.setSpan(new StyleSpan(bold && italic ? Typeface.BOLD_ITALIC : bold ? Typeface.BOLD : Typeface.ITALIC), from, to, mode);
            if (bold || (r.flags & PaneReplyInline.MATH) != 0) out.setSpan(new ForegroundColorSpan(p.accentText), from, to, mode);
            if ((r.flags & PaneReplyInline.MATH) != 0) {
                ReplacementSpan drawn = PaneInlineMath.span(p, r.text);
                if (drawn != null) out.setSpan(drawn, from, to, mode);
            }
            if ((r.flags & PaneReplyInline.CODE) != 0) {
                out.setSpan(new TypefaceSpan("monospace"), from, to, mode);
                out.setSpan(new RelativeSizeSpan(0.9f), from, to, mode);
                out.setSpan(new BackgroundColorSpan(Palette.mix(p.text, p.surface, 0.10f)), from, to, mode);
            }
            if (r.color != null) out.setSpan(new ForegroundColorSpan(r.color), from, to, mode);
            if (r.bg != null) out.setSpan(new BackgroundColorSpan(r.bg), from, to, mode);
            if (r.url != null && (r.flags & PaneReplyInline.IMAGE) == 0) out.setSpan(new Link(r.url, p.accentText), from, to, mode);
            if (docs != null && r instanceof DocLinks.Run) {
                ClickableSpan go = DocLinks.span((DocLinks.Run) r, docs, p.accentText);
                if (go != null) out.setSpan(go, from, to, mode);
            }
        }
        return out;
    }

    /**
     * Makes the links in `t` open on a tap and leaves every other tap to the view's own click listener: a movement
     * method would swallow those, and the reply folds and unfolds on a tap.
     */
    static void linkTaps(TextView t) {
        t.setOnTouchListener((v, e) -> {
            if (e.getAction() != MotionEvent.ACTION_UP || !(t.getText() instanceof Spanned) || t.getLayout() == null) return false;
            Layout layout = t.getLayout();
            int x = (int) e.getX() - t.getTotalPaddingLeft() + t.getScrollX();
            int y = (int) e.getY() - t.getTotalPaddingTop() + t.getScrollY();
            if (y < 0 || y > layout.getHeight()) return false;
            int line = layout.getLineForVertical(y);
            if (x < layout.getLineLeft(line) || x > layout.getLineRight(line)) return false;
            int at = layout.getOffsetForHorizontal(line, x);
            ClickableSpan[] hit = ((Spanned) t.getText()).getSpans(at, at, ClickableSpan.class);
            if (hit.length == 0) return false;
            hit[0].onClick(t);
            return true;
        });
    }

    private static final class Link extends ClickableSpan {
        private final String url;
        private final int color;

        Link(String url, int color) {
            this.url = url;
            this.color = color;
        }

        @Override
        public void onClick(View v) {
            try {
                v.getContext().startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
            } catch (ActivityNotFoundException ignored) {
                // no browser to hand it to; the address stays visible in the reply
            }
        }

        @Override
        public void updateDrawState(TextPaint ds) {
            ds.setColor(color);
            ds.setUnderlineText(true);
        }
    }
}
