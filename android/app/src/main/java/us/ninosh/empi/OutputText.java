package us.ninosh.empi;

import android.app.Activity;
import android.graphics.Typeface;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.util.HashSet;
import java.util.Set;

/**
 * Text an agent or a routine wrote (web RichText.tsx OutputText): drawn as markdown, with Show raw to get back exactly what
 * was printed (a log or JSON reads badly as markdown) and Copy. Which texts are shown raw is kept while the app runs, so a
 * redraw of the card does not flip it back.
 */
final class OutputText {
    private static final Set<Integer> RAW = new HashSet<>();

    private OutputText() {}

    static void add(Activity host, Palette p, LinearLayout out, String text) {
        if (text == null || text.isEmpty()) return;
        int key = text.hashCode();
        LinearLayout shown = UiKit.column(host);
        LinearLayout bar = UiKit.row(host);
        Button toggle = UiKit.button(host, p, "Show raw", UiKit.PLAIN, null);
        Runnable fill = () -> {
            boolean raw = RAW.contains(key);
            shown.removeAllViews();
            if (raw) shown.addView(mono(host, p, text));
            else new PaneReplyRender(host, p, () -> { }, null).size(13).selectable().into(shown, PaneReplyBlocks.parse(text));
            toggle.setText(raw ? "Show formatted" : "Show raw");
        };
        toggle.setOnClickListener(v -> {
            if (!RAW.add(key)) RAW.remove(key);
            fill.run();
        });
        fill.run();
        bar.addView(toggle, UiKit.lp(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT, 0, 0, UiKit.dp(host, 8), 0));
        bar.addView(PaneReplyCopy.button(host, p, "Copy", () -> text));
        out.addView(shown, UiKit.wide(host, 4));
        out.addView(bar, UiKit.wide(host, 2));
    }

    private static TextView mono(Activity host, Palette p, String text) {
        TextView t = UiKit.text(host, text, 12, p.text, false);
        t.setTypeface(Typeface.MONOSPACE);
        t.setTextIsSelectable(true);
        return t;
    }
}
