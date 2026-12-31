package us.ninosh.empi;

import android.app.Activity;
import android.graphics.drawable.GradientDrawable;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.util.List;
import java.util.function.Supplier;

/** One entry of the transcript as a view (web Bubbles.tsx Bubble): your words and the agent's as bubbles, a marker as a line, the tool side through {@link PaneTxSteps}. */
final class PaneTxBubbles {
    private final Activity host;
    private final Palette p;
    private final PaneTxSteps steps;
    private final PaneTxPins pins;
    private final PaneTxVoice voice;
    private final String pane;
    private final boolean mini;
    private final PaneReplySpans.Paths paths;

    /** `pane` is the pane the session belongs to: the pictures an agent's reply names are files on its host. */
    PaneTxBubbles(Activity host, Palette p, String pane, PaneTxPins pins, PaneTxVoice voice, PaneReplySpans.Paths paths) {
        this.host = host;
        this.paths = paths;
        this.p = p;
        this.pane = pane;
        // the pinned messages of all panes have no pane and stay roomy: the web's .pane-mini only reaches the pane page
        this.mini = pane != null && PaneMini.on(host);
        this.pins = pins;
        this.voice = voice;
        this.steps = new PaneTxSteps(host, p, pins);
    }

    /** What the list adds for one entry, margins included. */
    View entry(PaneTxEntry e, String hitId) {
        boolean hit = e.id.equals(hitId);
        View v;
        LinearLayout.LayoutParams lp = UiKit.lp(-1, -2, 0, gap(), 0, gap());
        if (PaneTxEntry.MARKER.equals(e.kind)) {
            TextView t = UiKit.text(host, "\u2014 " + e.text + " \u2014", 12, p.muted, false);
            t.setGravity(Gravity.CENTER);
            v = t;
        } else if (e.isMessage()) {
            v = message(e, hit);
        } else v = steps.step(e, hit);
        v.setLayoutParams(lp);
        return v;
    }

    View tools(List<PaneTxEntry> run, String hitId) {
        View v = steps.group(run, hitId);
        v.setLayoutParams(UiKit.lp(-1, -2, 0, gap(), 0, gap()));
        return v;
    }

    private int gap() {
        return UiKit.dp(host, mini ? 5 : 8);
    }

    private View message(PaneTxEntry e, boolean hit) {
        boolean user = PaneTxEntry.USER.equals(e.kind);
        String text = e.truncated ? e.text + "\n\u2026 (truncated)" : e.text;
        LinearLayout box = UiKit.column(host);
        int across = UiKit.dp(host, mini ? 11 : 14);
        int down = UiKit.dp(host, mini ? 7 : 10);
        float size = mini ? 14 : 15;
        box.setPadding(across, down, across, down);
        box.setBackground(bubble(user, hit));
        PaneTxVoice.Vi vi = user ? null : voice.vi(e.id);
        // the agent's words are redrawn in place when VI turns them into Vietnamese and back
        LinearLayout words = UiKit.column(host);
        Runnable draw = () -> {
            words.removeAllViews();
            new PaneReplyRender(host, p, () -> { }, pane).paths(paths).tapName("Message text").size(size).gap(mini ? 5 : 8).into(words, PaneReplyBlocks.parse(vi.shown(text)));
            PaneTxFoot.selectable(words);
        };
        if (!user) {
            draw.run();
            box.addView(words);
        } else {
            ComposeMode.Split sent = ComposeMode.split(text);
            if (sent.mode != null) box.addView(UiKit.chip(host, p, ComposeMode.label(sent.mode), p.blue, false), UiKit.lp(-2, -2, 0, 0, 0, UiKit.dp(host, 4)));
            TextView body = UiKit.text(host, PaneReplySpans.build(PaneTxLogic.urlRuns(sent.body), p), size, p.text, false);
            body.setTextIsSelectable(true);
            PaneReplySpans.linkTaps(body);
            // wrap, not the column's match-parent default: a match-parent child is left out of the bubble's width, so the mode chip alone set it
            box.addView(body, UiKit.lp(-2, -2, 0, 0, 0, 0));
        }
        for (String url : e.images) box.addView(PaneTxPicture.inline(host, p, url, null), UiKit.lp(-1, -2, 0, UiKit.dp(host, 6), 0, 0));
        String copy = e.truncated ? e.text + "\n\u2026 (cut short in the transcript view; Copy all has the whole message)" : text;
        Button lang = user ? null : voice.lang(p, vi, text, draw);
        Button speak = voice.speak(p, user ? ComposeMode.split(e.text).body : e.text);
        Supplier<String> copied = () -> e.truncated || user ? copy : vi.shown(copy);
        box.addView(PaneTxFoot.row(host, p, PaneTxFoot.stamp(e.ts), copied, pins.button(e), lang, speak), UiKit.lp(user ? -2 : -1, -2, 0, UiKit.dp(host, 4), 0, 0));
        // The bubble is at most 92% wide, and yours sits at the right edge.
        int gap = Math.round(PaneTxPicture.screenWidth(host) * 0.08f);
        LinearLayout side = UiKit.column(host);
        side.setGravity(user ? Gravity.END : Gravity.START);
        side.addView(box, UiKit.lp(-2, -2, user ? gap : 0, 0, user ? 0 : gap, 0));
        return side;
    }

    private GradientDrawable bubble(boolean user, boolean hit) {
        int fill = user ? p.userBubble : p.surface;
        int stroke = user ? p.userBubbleBorder : p.border;
        GradientDrawable d = hit ? UiKit.shape(host, fill, p.accent, 2, 18) : UiKit.shape(host, fill, stroke, 1, 18);
        float r = UiKit.dp(host, 18);
        float tail = UiKit.dp(host, 4);
        d.setCornerRadii(user ? new float[] {r, r, r, r, tail, tail, r, r} : new float[] {r, r, r, r, r, r, tail, tail});
        return d;
    }
}
