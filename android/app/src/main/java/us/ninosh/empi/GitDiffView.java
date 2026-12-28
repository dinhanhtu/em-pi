package us.ninosh.empi;

import android.app.Activity;
import android.graphics.Typeface;
import android.text.SpannableStringBuilder;
import android.text.Spanned;
import android.text.style.ForegroundColorSpan;
import android.view.View;
import android.widget.HorizontalScrollView;
import android.widget.TextView;

/** One file's diff, coloured by line (web GitDiff.tsx); a long line scrolls sideways instead of wrapping so the columns line up. */
final class GitDiffView {
    private GitDiffView() {}

    /** 'a' for an added line, 'd' for a removed one, 'h' for a hunk header, ' ' for anything else. */
    static char kind(String line) {
        if (line.startsWith("+") && !line.startsWith("+++")) return 'a';
        if (line.startsWith("-") && !line.startsWith("---")) return 'd';
        if (line.startsWith("@@")) return 'h';
        return ' ';
    }

    static View build(Activity host, Palette p, GitLog.Diff d) {
        if (d.text.isEmpty()) return UiKit.text(host, "No textual changes.", 13, p.muted, false);
        SpannableStringBuilder sb = new SpannableStringBuilder();
        for (String line : d.text.split("\n", -1)) {
            int from = sb.length();
            sb.append(line).append('\n');
            char k = kind(line);
            if (k != ' ') sb.setSpan(new ForegroundColorSpan(k == 'a' ? p.ok : k == 'd' ? p.bad : p.accentText), from, sb.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
        }
        if (d.truncated) sb.append("\u2026 cut here; the rest is in the terminal.\n");
        TextView tv = UiKit.text(host, sb, 12, p.text, false);
        tv.setTypeface(Typeface.MONOSPACE);
        tv.setTextIsSelectable(true);
        HorizontalScrollView scroll = new HorizontalScrollView(host);
        scroll.setBackground(UiKit.shape(host, p.bg, p.border, 1, 8));
        int pad = UiKit.dp(host, 8);
        tv.setPadding(pad, pad, pad, pad);
        scroll.addView(tv);
        return scroll;
    }
}
