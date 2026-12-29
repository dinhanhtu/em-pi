package us.ninosh.empi;

import android.app.Activity;
import android.graphics.Typeface;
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

        void remove(String id);

        void stop(String id);

        /** Whether the Console belongs to a pane, whose agent can be handed a run's output. */
        boolean canAsk();

        void ask(ConsoleLogic.Run r, String output);
    }

    private ConsoleRunCard() {}

    /** `output` is all of it once fetched (`whole`), else the end the list carries. */
    static Card build(Activity host, Palette p, ConsoleLogic.Run r, String output, boolean whole, boolean folded, long now, Actions a) {
        Card card = new Card(host);
        int state = r.running() ? p.accent : r.exit == 0 ? p.ok : p.bad;
        card.style(p, state, r.running() ? 0.16f : 0.10f, false);
        TextView command = UiKit.text(host, "$ " + r.command, 14, p.text, true);
        command.setTypeface(Typeface.MONOSPACE, Typeface.BOLD);
        command.setTextIsSelectable(true);
        card.body.addView(command);
        String line = ConsoleLogic.status(r, now) + (r.pinned ? " \u00b7 pinned" : "");
        card.body.addView(UiKit.text(host, line, 12, r.running() ? p.accentText : r.exit == 0 ? p.muted : p.bad, false), UiKit.wide(host, 2));
        if (!folded) card.body.addView(out(host, p, r, output), UiKit.wide(host, 8));
        card.body.addView(actions(host, p, r, output, whole, folded, a), UiKit.wide(host, 8));
        return card;
    }

    private static View out(Activity host, Palette p, ConsoleLogic.Run r, String output) {
        TextView tv = new TextView(host);
        if (output.isEmpty()) {
            tv.setText(r.running() ? "Nothing printed yet." : "(no output)");
            tv.setTextColor(PaneTermAnsi.screenFg(p.dark));
            tv.setAlpha(0.6f);
        } else {
            tv.setText(PaneTermRender.build(PaneTermFind.highlight(PaneTermAnsi.parse(output, p.dark), new int[0], 0, -1), p));
            tv.setTextColor(PaneTermAnsi.screenFg(p.dark));
        }
        tv.setTypeface(Typeface.MONOSPACE);
        tv.setTextSize(TypedValue.COMPLEX_UNIT_SP, UiKit.sp(host, 12));
        tv.setTextIsSelectable(true);
        int pad = UiKit.dp(host, 8);
        tv.setPadding(pad, pad, pad, pad);
        tv.setBackground(UiKit.shape(host, PaneTermAnsi.screenBg(p), p.border, 1, 8));
        return tv;
    }

    private static View actions(Activity host, Palette p, ConsoleLogic.Run r, String output, boolean whole, boolean folded, Actions a) {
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
        if (!r.running()) bs.add(UiKit.button(host, p, "Remove", UiKit.PLAIN, v -> a.remove(r.id)));
        HorizontalScrollView scroll = new HorizontalScrollView(host);
        scroll.setHorizontalScrollBarEnabled(false);
        scroll.addView(UiKit.bar(host, bs.toArray(new View[0])), new ViewGroup.LayoutParams(-2, -2));
        return scroll;
    }
}
