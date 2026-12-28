package us.ninosh.empi;

import android.app.Activity;
import android.graphics.Typeface;
import android.text.SpannableStringBuilder;
import android.text.Spanned;
import android.text.style.BackgroundColorSpan;
import android.text.style.ForegroundColorSpan;
import android.widget.TextView;

/** A diff as monospace text: added lines green, removed red, the rest quiet (the web's GitDiff and Bubbles diff). */
final class DiffText {
    private DiffText() {}

    /** Whether the line is a file header (`+++ b/x`, `--- a/x`) that a diff of one file opens with: not an added or removed line. */
    static boolean header(String line) {
        return line.startsWith("+++") || line.startsWith("---");
    }

    /** `git`: the text is a `git diff`, so its `+++`/`---` headers stay quiet and `@@` lines are marked; a tool's own diff has none. */
    static TextView make(Activity host, Palette p, String diff, boolean git) {
        SpannableStringBuilder out = new SpannableStringBuilder();
        for (String line : diff.split("\n", -1)) {
            int from = out.length();
            out.append(line).append('\n');
            char c = line.isEmpty() ? ' ' : line.charAt(0);
            int mode = Spanned.SPAN_EXCLUSIVE_EXCLUSIVE;
            if (git && header(line)) out.setSpan(new ForegroundColorSpan(p.muted), from, out.length(), mode);
            else if (git && line.startsWith("@@")) out.setSpan(new ForegroundColorSpan(p.accentText), from, out.length(), mode);
            else if (c == '+') out.setSpan(new BackgroundColorSpan(Palette.mix(p.ok, p.surface, 0.22f)), from, out.length(), mode);
            else if (c == '-') out.setSpan(new BackgroundColorSpan(Palette.mix(p.bad, p.surface, 0.22f)), from, out.length(), mode);
            else out.setSpan(new ForegroundColorSpan(p.muted), from, out.length(), mode);
        }
        TextView t = UiKit.text(host, out, 12, p.text, false);
        t.setTypeface(Typeface.MONOSPACE);
        t.setTextIsSelectable(true);
        return t;
    }
}
