package us.ninosh.empi;

import android.app.Activity;
import android.text.Spannable;
import android.text.SpannableString;
import android.text.style.BackgroundColorSpan;
import android.view.View;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/** One search match as a card: who said it and when, and the snippet with the searched word marked. */
final class PaneTxHitCard {
    private PaneTxHitCard() {
    }

    static View make(Activity host, Palette p, PaneTxAnswer.Hit h, String query, Runnable onTap) {
        LinearLayout c = UiKit.column(host);
        c.setBackground(UiKit.shape(host, p.surface, p.border, 1, 12));
        c.setPadding(UiKit.dp(host, 12), UiKit.dp(host, 10), UiKit.dp(host, 12), UiKit.dp(host, 10));
        c.setMinimumHeight(UiKit.dp(host, 44));
        c.setOnClickListener(v -> onTap.run());
        UsageTouch.named(c, "Jump to a search hit");
        List<String> parts = new ArrayList<>();
        String who = who(h.kind);
        if (!who.isEmpty()) parts.add(who);
        if (!h.tool.isEmpty()) parts.add(h.tool);
        String stamp = PaneTxFoot.stamp(h.ts);
        if (!stamp.isEmpty()) parts.add(stamp);
        c.addView(UiKit.text(host, String.join(" \u00b7 ", parts), 12, p.muted, false));
        SpannableString s = new SpannableString(h.snippet);
        String low = h.snippet.toLowerCase(Locale.ROOT);
        String q = query.toLowerCase(Locale.ROOT);
        for (int i = low.indexOf(q); !q.isEmpty() && i >= 0; i = low.indexOf(q, i + q.length()))
            s.setSpan(new BackgroundColorSpan(Palette.mix(p.amber, p.surface, 0.4f)), i, i + q.length(), Spannable.SPAN_EXCLUSIVE_EXCLUSIVE);
        TextView snippet = UiKit.text(host, s, 14, p.text, false);
        snippet.setMaxLines(4);
        c.addView(snippet);
        return c;
    }

    static String who(String kind) {
        switch (kind) {
            case "user": return "You";
            case "assistant": return "Agent";
            case "tool": return "Tool call";
            case "result": return "Tool result";
            default: return "";
        }
    }
}
