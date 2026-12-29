package us.ninosh.empi;

import android.content.Context;
import android.view.View;
import android.widget.LinearLayout;
import android.widget.TextView;

/** The three reply modes as chips above the message box, with the chosen one's hint under them (web ReplyModeChips). */
final class ComposeModeChips {
    interface Pick {
        void picked(String mode);
    }

    private final Context ctx;
    private final Palette p;
    private final LinearLayout root;
    private final LinearLayout chips;
    private final TextView hint;
    private final Pick pick;
    private final TextView[] views = new TextView[ComposeMode.ALL.length];

    ComposeModeChips(Context ctx, Palette p, Pick pick) {
        this.ctx = ctx;
        this.p = p;
        this.pick = pick;
        root = UiKit.column(ctx);
        chips = UiKit.row(ctx);
        hint = UiKit.text(ctx, "", 12, p.muted, false);
        for (int i = 0; i < views.length; i++) {
            String mode = ComposeMode.ALL[i];
            TextView t = UiKit.text(ctx, ComposeMode.label(mode), 13, p.text, true);
            t.setMinHeight(UiKit.dp(ctx, 36));
            t.setGravity(android.view.Gravity.CENTER);
            t.setPadding(UiKit.dp(ctx, 12), 0, UiKit.dp(ctx, 12), 0);
            t.setOnClickListener(v -> this.pick.picked(mode));
            views[i] = t;
            chips.addView(t, UiKit.lp(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT, 0, 0, UiKit.dp(ctx, 6), 0));
        }
        root.addView(chips);
        root.addView(hint, UiKit.wide(ctx, 2));
        show(ComposeMode.CHAT);
    }

    View view() {
        return root;
    }

    /** Marks `mode` as the chosen one. */
    void show(String mode) {
        for (int i = 0; i < views.length; i++) {
            boolean on = ComposeMode.ALL[i].equals(mode);
            views[i].setBackground(on ? UiKit.accentFill(ctx, p, 999) : UiKit.shape(ctx, p.surface, p.border, 1, 999));
            views[i].setTextColor(on ? p.accentFg : p.text);
            views[i].setSelected(on);
        }
        hint.setText(ComposeMode.hint(mode));
    }
}
