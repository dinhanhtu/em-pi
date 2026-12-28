package us.ninosh.empi;

import android.app.Activity;
import android.text.TextUtils;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.util.function.IntConsumer;

/** Where the reader is among the marked words: previous, next and clear (web MatchBar.tsx). */
final class PaneTxMarkBar {
    private final Activity host;
    private final IntConsumer onStep;
    private final Runnable onClear;
    private final String none;
    private final LinearLayout bar;
    private Palette p;
    private TextView label;
    private Button previous;
    private Button next;
    private String query;
    private int at;
    private int count;

    /** `none` is what the bar says when the word is not in the text. */
    PaneTxMarkBar(Activity host, Palette p, String none, IntConsumer onStep, Runnable onClear) {
        this.host = host;
        this.p = p;
        this.none = none;
        this.onStep = onStep;
        this.onClear = onClear;
        bar = UiKit.row(host);
        build();
    }

    View view() {
        return bar;
    }

    void relook(Palette next) {
        p = next;
        build();
    }

    /** Shows the word and the mark `at` (from 0) of `count`; a null word hides the bar. */
    void set(String word, int index, int total) {
        query = word;
        at = index;
        count = total;
        bar.setVisibility(word == null ? View.GONE : View.VISIBLE);
        if (word == null) return;
        label.setText("\u201c" + word + "\u201d \u00b7 " + (total == 0 ? none : (index + 1) + " of " + total));
        previous.setEnabled(total > 1);
        next.setEnabled(total > 1);
    }

    private void build() {
        bar.removeAllViews();
        bar.setGravity(Gravity.CENTER_VERTICAL);
        bar.setBackgroundColor(p.surface);
        bar.setPadding(UiKit.dp(host, 12), UiKit.dp(host, 2), UiKit.dp(host, 4), UiKit.dp(host, 2));
        label = UiKit.text(host, "", 13, p.muted, false);
        label.setSingleLine(true);
        label.setEllipsize(TextUtils.TruncateAt.END);
        bar.addView(label, new LinearLayout.LayoutParams(0, -2, 1));
        previous = tool("\u25b2", "Previous match", v -> onStep.accept(-1));
        next = tool("\u25bc", "Next match", v -> onStep.accept(1));
        bar.addView(previous);
        bar.addView(next);
        bar.addView(tool("\u2715", "Clear highlights", v -> onClear.run()));
        set(query, at, count);
    }

    private Button tool(String glyph, String description, View.OnClickListener tap) {
        Button b = UiKit.button(host, p, glyph, UiKit.PLAIN, tap);
        b.setContentDescription(description);
        b.setMinWidth(UiKit.dp(host, 44));
        b.setPadding(0, 0, 0, 0);
        b.setBackground(null);
        return b;
    }
}
