package us.ninosh.empi;

import android.app.Activity;
import android.graphics.drawable.GradientDrawable;
import android.view.Gravity;
import android.view.View;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.util.List;

/** One entry of the transcript as a view (web Bubbles.tsx Bubble): your words and the agent's as bubbles, a marker as a line, the tool side through {@link PaneTxSteps}. */
final class PaneTxBubbles {
    private final Activity host;
    private final Palette p;
    private final PaneTxSteps steps;
    private final PaneTxPins pins;
    private final String pane;

    /** `pane` is the pane the session belongs to: the pictures an agent's reply names are files on its host. */
    PaneTxBubbles(Activity host, Palette p, String pane, PaneTxPins pins) {
        this.host = host;
        this.p = p;
        this.pane = pane;
        this.pins = pins;
        this.steps = new PaneTxSteps(host, p, pins);
    }

    /** What the list adds for one entry, margins included. */
    View entry(PaneTxEntry e) {
        View v;
        LinearLayout.LayoutParams lp = UiKit.lp(-1, -2, 0, UiKit.dp(host, 8), 0, UiKit.dp(host, 8));
        if (PaneTxEntry.MARKER.equals(e.kind)) {
            TextView t = UiKit.text(host, "\u2014 " + e.text + " \u2014", 12, p.muted, false);
            t.setGravity(Gravity.CENTER);
            v = t;
        } else if (e.isMessage()) {
            v = message(e);
        } else v = steps.step(e);
        v.setLayoutParams(lp);
        return v;
    }

    View tools(List<PaneTxEntry> run) {
        View v = steps.group(run);
        v.setLayoutParams(UiKit.lp(-1, -2, 0, UiKit.dp(host, 8), 0, UiKit.dp(host, 8)));
        return v;
    }

    private View message(PaneTxEntry e) {
        boolean user = PaneTxEntry.USER.equals(e.kind);
        String text = e.truncated ? e.text + "\n\u2026 (truncated)" : e.text;
        LinearLayout box = UiKit.column(host);
        box.setPadding(UiKit.dp(host, 14), UiKit.dp(host, 10), UiKit.dp(host, 14), UiKit.dp(host, 10));
        box.setBackground(bubble(user));
        if (!user) {
            new PaneReplyRender(host, p, () -> { }, pane).into(box, PaneReplyBlocks.parse(text));
            PaneTxFoot.selectable(box);
        } else {
            ComposeMode.Split sent = ComposeMode.split(text);
            if (sent.mode != null) box.addView(UiKit.chip(host, p, ComposeMode.label(sent.mode), p.blue, false), UiKit.lp(-2, -2, 0, 0, 0, UiKit.dp(host, 4)));
            TextView body = UiKit.text(host, PaneReplySpans.build(PaneTxLogic.urlRuns(sent.body), p), 15, p.text, false);
            body.setTextIsSelectable(true);
            PaneReplySpans.linkTaps(body);
            box.addView(body);
        }
        for (String url : e.images) box.addView(PaneTxPicture.inline(host, p, url, null), UiKit.lp(-1, -2, 0, UiKit.dp(host, 6), 0, 0));
        String copy = e.truncated ? e.text + "\n\u2026 (cut short in the transcript view; Copy all has the whole message)" : text;
        box.addView(PaneTxFoot.row(host, p, PaneTxFoot.stamp(e.ts), copy, pins.button(e)), UiKit.lp(-1, -2, 0, UiKit.dp(host, 4), 0, 0));
        // The bubble is at most 92% wide, and yours sits at the right edge.
        int gap = Math.round(PaneTxPicture.screenWidth(host) * 0.08f);
        LinearLayout side = UiKit.column(host);
        side.setGravity(user ? Gravity.END : Gravity.START);
        side.addView(box, UiKit.lp(-2, -2, user ? gap : 0, 0, user ? 0 : gap, 0));
        return side;
    }

    private GradientDrawable bubble(boolean user) {
        int fill = user ? Palette.mix(p.accent, p.surface, p.dark ? 0.28f : 0.55f) : p.surface;
        int stroke = user ? Palette.mix(p.accentText, p.surface, 0.24f) : p.border;
        GradientDrawable d = UiKit.shape(host, fill, stroke, 1, 18);
        float r = UiKit.dp(host, 18);
        float tail = UiKit.dp(host, 4);
        d.setCornerRadii(user ? new float[] {r, r, r, r, tail, tail, r, r} : new float[] {r, r, r, r, r, r, tail, tail});
        return d;
    }
}
