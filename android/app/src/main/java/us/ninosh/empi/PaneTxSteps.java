package us.ninosh.empi;

import android.app.Activity;
import android.graphics.Color;
import android.graphics.Typeface;
import android.text.SpannableStringBuilder;
import android.text.Spanned;
import android.text.style.BackgroundColorSpan;
import android.text.style.ForegroundColorSpan;
import android.view.View;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.util.List;

/** The tool side of a transcript (web Bubbles.tsx Bubble tool/result/diff and ToolGroup): calls as one monospace line, diffs and results folded, runs of them under one heading. */
final class PaneTxSteps {
    private final Activity host;
    private final Palette p;
    private final PaneTxPins pins;

    PaneTxSteps(Activity host, Palette p, PaneTxPins pins) {
        this.host = host;
        this.p = p;
        this.pins = pins;
    }

    private static String shown(PaneTxEntry e) {
        return e.truncated ? e.text + "\n\u2026 (truncated)" : e.text;
    }

    private int soft() {
        return Palette.mix(p.accentText, p.surface, 0.10f);
    }

    /** `hit`: the message a search or a jump opened: outlined, and opened when it folds. */
    View step(PaneTxEntry e, boolean hit) {
        View v = e.diff != null ? edit(e, hit) : PaneTxEntry.TOOL.equals(e.kind) ? call(e) : result(e, hit);
        if (!hit) return v;
        LinearLayout ring = UiKit.column(host);
        ring.setPadding(UiKit.dp(host, 2), UiKit.dp(host, 2), UiKit.dp(host, 2), UiKit.dp(host, 2));
        ring.setBackground(UiKit.shape(host, Color.TRANSPARENT, p.accent, 2, 10));
        ring.addView(v);
        return ring;
    }

    /** A run of steps under a heading that names the calls; the steps are made when it is opened, and it is open when the hit is in it. */
    View group(List<PaneTxEntry> steps, String hitId) {
        boolean holdsHit = false;
        for (PaneTxEntry s : steps) holdsHit |= s.id.equals(hitId);
        LinearLayout box = PaneTxSteps.card(host, soft(), 12);
        box.setPadding(UiKit.dp(host, 12), 0, UiKit.dp(host, 12), 0);
        box.addView(PaneTxFold.make(host, PaneTxLogic.toolSummary(steps), 13, p.muted, false, () -> {
            LinearLayout body = UiKit.column(host);
            for (PaneTxEntry s : steps) body.addView(step(s, s.id.equals(hitId)), UiKit.lp(-1, -2, 0, 0, 0, UiKit.dp(host, 6)));
            return body;
        }, holdsHit));
        return box;
    }

    private static LinearLayout card(Activity host, int fill, float radiusDp) {
        LinearLayout box = UiKit.column(host);
        box.setBackground(UiKit.shape(host, fill, fill, 0, radiusDp));
        return box;
    }

    private View call(PaneTxEntry e) {
        LinearLayout box = UiKit.column(host);
        TextView t = UiKit.text(host, shown(e), 12, p.accentText, false);
        t.setTypeface(Typeface.MONOSPACE);
        t.setTextIsSelectable(true);
        box.addView(t);
        pictures(box, e);
        return box;
    }

    private View edit(PaneTxEntry e, boolean hit) {
        return PaneTxFold.make(host, shown(e), 12, p.accentText, true, () -> {
            LinearLayout body = UiKit.column(host);
            body.addView(diff(e.diff));
            body.addView(PaneTxFoot.row(host, p, "", e.diff, pins.button(e)));
            return body;
        }, hit);
    }

    private View result(PaneTxEntry e, boolean hit) {
        LinearLayout box = card(host, soft(), 10);
        box.setPadding(UiKit.dp(host, 12), 0, UiKit.dp(host, 12), 0);
        String name = (e.tool != null ? e.tool : "result") + (e.text.startsWith("error:") ? " (error)" : "");
        box.addView(PaneTxFold.make(host, name, 12, p.muted, false, () -> {
            LinearLayout body = UiKit.column(host);
            pictures(body, e);
            TextView pre = UiKit.text(host, shown(e), 12, p.muted, false);
            pre.setTypeface(Typeface.MONOSPACE);
            pre.setTextIsSelectable(true);
            body.addView(pre);
            body.addView(PaneTxFoot.row(host, p, "", e.text, pins.button(e)));
            return body;
        }, e.hasImages() || hit));
        return box;
    }

    private void pictures(LinearLayout into, PaneTxEntry e) {
        for (String url : e.images) into.addView(PaneTxPicture.inline(host, p, url, null), UiKit.lp(-1, -2, 0, UiKit.dp(host, 6), 0, 0));
    }

    /** Lines starting + are green, - red and the rest (the file or operation) quiet, as the web's diff. */
    private TextView diff(String diff) {
        SpannableStringBuilder out = new SpannableStringBuilder();
        for (String line : diff.split("\n", -1)) {
            int from = out.length();
            out.append(line).append('\n');
            char c = line.isEmpty() ? ' ' : line.charAt(0);
            int mode = Spanned.SPAN_EXCLUSIVE_EXCLUSIVE;
            if (c == '+') out.setSpan(new BackgroundColorSpan(Palette.mix(p.ok, p.surface, 0.22f)), from, out.length(), mode);
            else if (c == '-') out.setSpan(new BackgroundColorSpan(Palette.mix(p.bad, p.surface, 0.22f)), from, out.length(), mode);
            else out.setSpan(new ForegroundColorSpan(p.muted), from, out.length(), mode);
        }
        TextView t = UiKit.text(host, out, 12, p.text, false);
        t.setTypeface(Typeface.MONOSPACE);
        t.setTextIsSelectable(true);
        return t;
    }
}
