package us.ninosh.empi;

import android.app.Activity;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;

/** One proposal card of the steward desk (the web's `desk-send`): a title, a line, a note, and a primary button next to Dismiss. */
final class StewardCardBox {
    static final int NOTE_OK = 0;
    static final int NOTE_BAD = 1;

    private StewardCardBox() {}

    /** A null `primary` leaves the buttons out (a card that is already settled); a null `dismiss` leaves that button out. */
    static View build(Activity ctx, Palette p, String title, String line, String note, int noteTone, String primary, boolean enabled, Runnable onPrimary, Runnable dismiss) {
        LinearLayout box = UiKit.column(ctx);
        int pad = UiKit.dp(ctx, 12);
        box.setPadding(pad, pad, pad, pad);
        box.setBackground(UiKit.shape(ctx, p.surface, p.border, 1, 12));
        box.addView(UiKit.text(ctx, title, 14, p.text, true));
        if (line != null && !line.isEmpty()) box.addView(UiKit.text(ctx, line, 14, p.text, false), UiKit.lp(-1, -2, 0, UiKit.dp(ctx, 4), 0, 0));
        if (note != null && !note.isEmpty()) {
            box.addView(UiKit.text(ctx, note, 13, noteTone == NOTE_OK ? p.ok : p.bad, false), UiKit.lp(-1, -2, 0, UiKit.dp(ctx, 4), 0, 0));
        }
        if (primary != null || dismiss != null) {
            LinearLayout actions = UiKit.row(ctx);
            if (primary != null) {
                Button go = UiKit.button(ctx, p, primary, UiKit.PRIMARY, v -> onPrimary.run());
                go.setEnabled(enabled);
                actions.addView(go, half(ctx, dismiss != null));
            }
            if (dismiss != null) actions.addView(UiKit.button(ctx, p, "Dismiss", UiKit.PLAIN, v -> dismiss.run()), half(ctx, false));
            box.addView(actions, UiKit.lp(-1, -2, 0, UiKit.dp(ctx, 8), 0, 0));
        }
        box.setLayoutParams(UiKit.wide(ctx, 8));
        return box;
    }

    private static LinearLayout.LayoutParams half(Activity ctx, boolean gap) {
        LinearLayout.LayoutParams l = UiKit.lp(0, -2, 0, 0, gap ? UiKit.dp(ctx, 6) : 0, 0);
        l.weight = 1;
        return l;
    }
}
