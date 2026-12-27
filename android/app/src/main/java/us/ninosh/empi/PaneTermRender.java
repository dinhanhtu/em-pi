package us.ninosh.empi;

import android.graphics.Typeface;
import android.text.Spannable;
import android.text.SpannableStringBuilder;
import android.text.style.BackgroundColorSpan;
import android.text.style.ForegroundColorSpan;
import android.text.style.StyleSpan;
import android.text.style.UnderlineSpan;

import java.util.List;

/** Turns the screen's styled pieces into the text the view shows, with the web's colouring of reverse video, dim text and search marks. */
final class PaneTermRender {
    private static final float DIM = 0.65f; // the web's opacity for dim text
    private static final int MARK = 0xFFF5A524;

    private PaneTermRender() {}

    static SpannableStringBuilder build(List<PaneTermFind.Piece> pieces, Palette p) {
        int bgDefault = PaneTermAnsi.screenBg(p);
        int fgDefault = PaneTermAnsi.screenFg(p.dark);
        int match = Palette.mix(MARK, bgDefault, 0.4f);
        SpannableStringBuilder out = new SpannableStringBuilder();
        for (PaneTermFind.Piece piece : pieces) {
            PaneTermAnsi.Style s = piece.style;
            int fg = s.reverse ? (s.bg != 0 ? s.bg : bgDefault) : s.fg;
            int bg = s.reverse ? (s.fg != 0 ? s.fg : fgDefault) : s.bg;
            if (s.dim) {
                fg = Palette.mix(fg != 0 ? fg : fgDefault, bgDefault, DIM);
                if (bg != 0) bg = Palette.mix(bg, bgDefault, DIM);
            }
            // A mark replaces the cell's own background; the current one also takes the accent's text colour.
            if (piece.hit == PaneTermFind.MATCH) bg = match;
            if (piece.hit == PaneTermFind.CURRENT) {
                bg = p.accent;
                fg = p.accentFg;
            }
            int from = out.length();
            out.append(piece.text);
            int to = out.length();
            if (fg != 0) out.setSpan(new ForegroundColorSpan(fg), from, to, Spannable.SPAN_EXCLUSIVE_EXCLUSIVE);
            if (bg != 0) out.setSpan(new BackgroundColorSpan(bg), from, to, Spannable.SPAN_EXCLUSIVE_EXCLUSIVE);
            if (s.bold) out.setSpan(new StyleSpan(Typeface.BOLD), from, to, Spannable.SPAN_EXCLUSIVE_EXCLUSIVE);
            if (s.underline) out.setSpan(new UnderlineSpan(), from, to, Spannable.SPAN_EXCLUSIVE_EXCLUSIVE);
        }
        return out;
    }
}
