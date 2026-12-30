package us.ninosh.empi;

import android.app.Activity;
import android.graphics.Rect;
import android.graphics.Typeface;
import android.text.Layout;
import android.util.TypedValue;
import android.view.View;
import android.view.ViewGroup;
import android.widget.HorizontalScrollView;
import android.widget.TextView;

import java.util.ArrayList;
import java.util.List;

/** One run of the Console as a card: its command, how it ended, what it printed (colours kept) and the buttons that act on it. */
final class ConsoleRunCard {
    interface Actions {
        void fold(String id);

        void more(String id);

        void rerun(String command);

        void edit(String command);

        void pin(String id, boolean pinned);

        void label(String id, String label);

        void remove(String id);

        void stop(String id);

        /** Makes the run's public link (after the warning). */
        void share(String id);

        void revoke(String id);

        /** Copies the link made from the token, or sends it with the share sheet. */
        void link(String token, boolean send);

        /** Whether the Console belongs to a pane, whose agent can be handed a run's output. */
        boolean canAsk();

        void ask(ConsoleLogic.Run r, String output);
    }

    private ConsoleRunCard() {}

    /** `output` is all of it once fetched (`whole`), else the end the list carries. */
    static Card build(Activity host, Palette p, ConsoleLogic.Run r, String output, boolean whole, boolean folded, long now, Actions a, ConsoleFind.Look look) {
        Card card = new Card(host);
        int state = r.running() ? p.accent : r.exit == 0 ? p.ok : p.bad;
        card.style(p, state, r.running() ? 0.16f : 0.10f, false);
        if (!r.label.isEmpty()) card.body.addView(UiKit.text(host, r.label, 15, p.text, true), UiKit.wide(host, 0));
        TextView command = UiKit.text(host, "$ " + r.command, 14, p.text, true);
        command.setTypeface(Typeface.MONOSPACE, Typeface.BOLD);
        command.setTextIsSelectable(true);
        card.body.addView(command);
        String line = ConsoleLogic.status(r, now) + (r.pinned ? " \u00b7 pinned" : "");
        card.body.addView(UiKit.text(host, line, 12, r.running() ? p.accentText : r.exit == 0 ? p.muted : p.bad, false), UiKit.wide(host, 2));
        int left = ConsoleShare.minutesLeft(r, now);
        if (left > 0) card.body.addView(UiKit.text(host, ConsoleShare.lineOf(left), 12, p.muted, false), UiKit.wide(host, 2));
        if (!folded) card.body.addView(out(host, p, r, output, look), UiKit.wide(host, 8));
        card.body.addView(actions(host, p, r, output, whole, folded, left > 0, a), UiKit.wide(host, 8));
        return card;
    }

    private static View out(Activity host, Palette p, ConsoleLogic.Run r, String output, ConsoleFind.Look look) {
        TextView tv = new TextView(host);
        List<PaneTermAnsi.Span> spans = PaneTermAnsi.parse(output, p.dark);
        if (look.searching() && look.only) spans = ConsoleFind.keepLines(spans, look.query);
        if (output.isEmpty() || spans.isEmpty()) {
            tv.setText(!output.isEmpty() ? "No line matches." : r.running() ? "Nothing printed yet." : "(no output)");
            tv.setTextColor(PaneTermAnsi.screenFg(p.dark));
            tv.setAlpha(0.6f);
        } else {
            int[] starts = look.searching() ? PaneTermFind.starts(ConsoleFind.text(spans), look.query) : new int[0];
            tv.setText(PaneTermRender.build(PaneTermFind.highlight(spans, starts, look.query.length(), look.current), p));
            tv.setTextColor(PaneTermAnsi.screenFg(p.dark));
            if (look.scroll && look.current >= 0 && look.current < starts.length) reveal(tv, starts[look.current]);
        }
        tv.setTypeface(Typeface.MONOSPACE);
        tv.setTextSize(TypedValue.COMPLEX_UNIT_SP, UiKit.sp(host, 12));
        tv.setTextIsSelectable(true);
        int pad = UiKit.dp(host, 8);
        tv.setPadding(pad, pad, pad, pad);
        tv.setBackground(UiKit.shape(host, PaneTermAnsi.screenBg(p), p.border, 1, 8));
        return tv;
    }

    /** Brings the line holding the match into view with two lines around it, once the text has been laid out. */
    private static void reveal(TextView tv, int offset) {
        tv.addOnLayoutChangeListener(new View.OnLayoutChangeListener() {
            @Override
            public void onLayoutChange(View v, int l, int t, int r, int b, int ol, int ot, int or, int ob) {
                tv.removeOnLayoutChangeListener(this);
                tv.post(() -> {
                    Layout layout = tv.getLayout();
                    if (layout == null || offset > layout.getText().length()) return;
                    int line = layout.getLineForOffset(offset);
                    int around = tv.getLineHeight() * 2;
                    tv.requestRectangleOnScreen(new Rect(0, Math.max(0, layout.getLineTop(line) - around), tv.getWidth(), layout.getLineBottom(line) + around), false);
                });
            }
        });
    }

    private static View actions(Activity host, Palette p, ConsoleLogic.Run r, String output, boolean whole, boolean folded, boolean linked, Actions a) {
        List<View> bs = new ArrayList<>();
        if (r.running()) bs.add(UiKit.button(host, p, "Stop", UiKit.DANGER, v -> a.stop(r.id)));
        bs.add(UiKit.button(host, p, folded ? "Show output" : "Hide output", UiKit.PLAIN, v -> a.fold(r.id)));
        // a running command's tail is what is wanted, and a copy of all of it would be stale at once
        if (r.shortened && !whole && !r.running()) bs.add(UiKit.button(host, p, "Show all output", UiKit.PLAIN, v -> a.more(r.id)));
        bs.add(PaneReplyCopy.button(host, p, r.shortened && !whole ? "Copy end" : "Copy", () -> ConsoleLogic.plain(output)));
        if (a.canAsk() && !output.trim().isEmpty()) bs.add(UiKit.button(host, p, "Ask agent", UiKit.PLAIN, v -> a.ask(r, output)));
        bs.add(UiKit.button(host, p, "Rerun", UiKit.PLAIN, v -> a.rerun(r.command)));
        bs.add(UiKit.button(host, p, "Edit", UiKit.PLAIN, v -> a.edit(r.command)));
        bs.add(UiKit.button(host, p, r.pinned ? "Unpin" : "Pin", UiKit.PLAIN, v -> a.pin(r.id, !r.pinned)));
        bs.add(UiKit.button(host, p, r.label.isEmpty() ? "Label" : "Rename", UiKit.PLAIN, v -> ConsoleLabel.ask(host, p, r.label, text -> a.label(r.id, text))));
        if (linked) {
            bs.add(UiKit.button(host, p, "Copy link", UiKit.PLAIN, v -> a.link(r.shareToken, false)));
            bs.add(UiKit.button(host, p, "Send\u2026", UiKit.PLAIN, v -> a.link(r.shareToken, true)));
            bs.add(UiKit.button(host, p, "Revoke link", UiKit.PLAIN, v -> a.revoke(r.id)));
        } else if (ConsoleShare.canShare(r, output)) {
            bs.add(UiKit.button(host, p, "Share", UiKit.PLAIN, v -> a.share(r.id)));
        }
        if (!r.running()) bs.add(UiKit.button(host, p, "Remove", UiKit.PLAIN, v -> a.remove(r.id)));
        HorizontalScrollView scroll = new HorizontalScrollView(host);
        scroll.setHorizontalScrollBarEnabled(false);
        scroll.addView(UiKit.bar(host, bs.toArray(new View[0])), new ViewGroup.LayoutParams(-2, -2));
        return scroll;
    }
}
