package us.ninosh.empi;

import android.app.Activity;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

/** The few views the steward's parts share, so they look alike. */
final class PaneStewUi {
    private PaneStewUi() {}

    /** The status chip's word (web/src/ui/Chip.tsx): the pane card says waiting and busy, the steward says what the agent is doing. */
    static String statusWord(String status) {
        return "attention".equals(status) ? "needs you" : "working".equals(status) ? "working" : "idle";
    }

    static TextView statusChip(Activity host, Palette p, String status) {
        TextView chip = UiKit.chip(host, p, statusWord(status), p.state(status), true);
        chip.setContentDescription("Status: " + status);
        return chip;
    }

    /** A button whose pressed state shows (web aria-pressed): filled when on. */
    static Button toggle(Activity host, Palette p, String label, boolean pressed, View.OnClickListener onClick) {
        Button b = UiKit.button(host, p, label, pressed ? UiKit.PRIMARY : UiKit.PLAIN, onClick);
        b.setSelected(pressed);
        return b;
    }

    static TextView note(Activity host, Palette p, String text, boolean error) {
        TextView t = UiKit.text(host, text, 13, error ? p.bad : p.muted, false);
        t.setPadding(0, UiKit.dp(host, 4), 0, 0);
        return t;
    }

    /** Adds a view left aligned at its own width, `topDp` below the one before. */
    static void addWrap(Activity host, LinearLayout column, View v, int topDp) {
        column.addView(v, UiKit.lp(-2, -2, 0, UiKit.dp(host, topDp), 0, 0));
    }
}
