package us.ninosh.empi;

import android.app.Activity;
import android.graphics.Typeface;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

/** One changed file (web GitFiles.tsx): its status letter, its path (a tap shows or hides its diff) and an optional button. */
final class GitFileRow {
    private GitFileRow() {}

    static int hue(Palette p, String letter) {
        switch (letter) {
            case "A": return p.ok;
            case "D":
            case "U": return p.bad;
            case "M":
            case "T": return p.warn;
            case "?": return p.muted;
            default: return p.accentText;
        }
    }

    /** `action` and `act` may be null (a commit's files have none); `diff` is the opened diff or null. */
    static View build(Activity host, Palette p, String letter, String shown, String action, boolean enabled, Runnable act, Runnable toggle, View diff) {
        LinearLayout box = UiKit.column(host);
        box.setBackground(UiKit.glow(host, p, hue(p, letter), 0.09f, 12));
        box.setPadding(UiKit.dp(host, 8), 0, UiKit.dp(host, 8), 0);
        LinearLayout row = UiKit.row(host);
        TextView chip = UiKit.chip(host, p, letter, hue(p, letter), true);
        chip.setContentDescription(GitLogic.statusWord(letter));
        chip.setMinWidth(UiKit.dp(host, 28));
        chip.setGravity(Gravity.CENTER);
        row.addView(chip, UiKit.lp(-2, -2, 0, 0, UiKit.dp(host, 8), 0));
        TextView path = UiKit.text(host, shown, 13, p.text, false);
        path.setTypeface(Typeface.MONOSPACE);
        path.setMinHeight(UiKit.dp(host, 44));
        path.setGravity(Gravity.CENTER_VERTICAL);
        path.setOnClickListener(v -> toggle.run());
        path.setContentDescription(shown + ", shows its diff");
        row.addView(path, new LinearLayout.LayoutParams(0, -2, 1f));
        if (action != null) {
            Button b = UiKit.button(host, p, action, UiKit.PLAIN, v -> act.run());
            b.setEnabled(enabled);
            row.addView(b, UiKit.lp(-2, -2, UiKit.dp(host, 6), 0, 0, 0));
        }
        box.addView(row, UiKit.wide(host, 0));
        if (diff != null) box.addView(diff, UiKit.wide(host, 2));
        return box;
    }
}
