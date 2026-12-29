package us.ninosh.empi;

import android.app.Activity;
import android.graphics.Typeface;
import android.view.Gravity;
import android.view.View;
import android.widget.LinearLayout;
import android.widget.TextView;

import us.ninosh.empi.ExplorerData.Entry;

/** One line of a folder listing or of a list of paths: an icon, a name, a mark when git reports a change, and a word on the right. */
final class ExplorerRows {
    private ExplorerRows() {}

    static View build(Activity host, Palette p, boolean dir, String name, String meta, boolean changed, Runnable tap) {
        LinearLayout row = UiKit.row(host);
        row.setMinimumHeight(UiKit.dp(host, 48));
        row.setGravity(Gravity.CENTER_VERTICAL);
        row.setOnClickListener(v -> tap.run());
        row.setContentDescription((dir ? "Folder " : "File ") + name);
        TextView icon = UiKit.text(host, dir ? "\u25A4\uFE0E" : "\u25AB\uFE0E", 16, dir ? p.accentText : p.muted, true);
        icon.setMinWidth(UiKit.dp(host, 28));
        row.addView(icon);
        TextView label = UiKit.text(host, name, 14, p.text, dir);
        label.setTypeface(Typeface.MONOSPACE, dir ? Typeface.BOLD : Typeface.NORMAL);
        label.setSingleLine(true);
        label.setEllipsize(android.text.TextUtils.TruncateAt.MIDDLE);
        row.addView(label, new LinearLayout.LayoutParams(0, -2, 1f));
        if (changed) {
            TextView dot = UiKit.text(host, "\u25cf", 12, p.warn, false);
            dot.setContentDescription("Changed");
            row.addView(dot, UiKit.lp(-2, -2, UiKit.dp(host, 6), 0, 0, 0));
        }
        row.addView(UiKit.text(host, meta, 12, p.muted, false), UiKit.lp(-2, -2, UiKit.dp(host, 8), 0, 0, 0));
        return row;
    }

    static View entry(Activity host, Palette p, Entry e, boolean changed, long now, Runnable tap) {
        return build(host, p, e.dir, e.name, ExplorerLogic.meta(e, now), changed, tap);
    }

    /** The row that goes up one folder. */
    static View up(Activity host, Palette p, Runnable tap) {
        return build(host, p, true, "..", "parent", false, tap);
    }

    /** A line of grey text on its own: a note under a list. */
    static TextView note(Activity host, Palette p, String text) {
        return UiKit.text(host, text, 13, p.muted, false);
    }
}
