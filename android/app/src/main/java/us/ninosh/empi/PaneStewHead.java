package us.ninosh.empi;

import android.app.Activity;
import android.text.SpannableStringBuilder;
import android.text.Spanned;
import android.text.style.ForegroundColorSpan;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.util.List;

/** The open steward's first line: the status hint, model, context fill and git on one line, and the button that reads the report aloud. */
final class PaneStewHead {
    private final Activity host;
    private final Palette p;
    private final LinearLayout row;
    private final TextView hint;
    private final TextView line;

    PaneStewHead(Activity host, Palette p) {
        this.host = host;
        this.p = p;
        row = UiKit.row(host);
        row.setGravity(Gravity.CENTER_VERTICAL);
        LinearLayout words = UiKit.column(host);
        hint = UiKit.text(host, "", 12, p.muted, false);
        line = UiKit.text(host, "", 13, p.muted, false);
        words.addView(hint);
        words.addView(line);
        row.addView(words, new LinearLayout.LayoutParams(0, -2, 1));
    }

    View view() {
        return row;
    }

    /** `read` is null when nothing can be read aloud; otherwise the button's tap. */
    void show(String hintText, List<PaneHeadFormat.Part> parts, boolean reading, Runnable read) {
        hint.setText(hintText);
        hint.setVisibility(hintText.isEmpty() ? View.GONE : View.VISIBLE);
        SpannableStringBuilder out = new SpannableStringBuilder();
        for (PaneHeadFormat.Part part : parts) {
            if (out.length() > 0) out.append(" \u00b7 ");
            int from = out.length();
            out.append(part.text);
            out.setSpan(new ForegroundColorSpan(PaneHeadTone.color(p, part.tone)), from, out.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
        }
        line.setText(out);
        line.setVisibility(out.length() == 0 ? View.GONE : View.VISIBLE);
        while (row.getChildCount() > 1) row.removeViewAt(1);
        if (read == null) return;
        Button speaker = PaneStewUi.toggle(host, p, reading ? "Stop reading" : "Read aloud", reading, v -> read.run());
        speaker.setContentDescription(reading ? "Stop reading" : "Read the report aloud");
        row.addView(speaker, UiKit.lp(-2, -2, UiKit.dp(host, 8), 0, 0, 0));
    }
}
