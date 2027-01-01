package us.ninosh.empi;

import android.app.Activity;
import android.text.Editable;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.EditText;
import android.widget.HorizontalScrollView;
import android.widget.LinearLayout;

/** The row under the command box: the arrows that step through past commands, the Pad key that shows the terminal's key pad, and the pieces a phone keyboard hides (web Console key row). */
final class ConsoleKeys {
    private ConsoleKeys() {}

    static HorizontalScrollView row(Activity host, Palette p, EditText input, Runnable older, Runnable newer, Runnable attach, Runnable recent, Button pad) {
        HorizontalScrollView scroll = new HorizontalScrollView(host);
        scroll.setHorizontalScrollBarEnabled(false);
        LinearLayout bar = UiKit.row(host);
        add(host, bar, key(host, p, "\u2191", "Previous command", v -> older.run()));
        add(host, bar, key(host, p, "\u2193", "Next command", v -> newer.run()));
        add(host, bar, key(host, p, "Attach", "Send a file from this phone and put its path in the command", v -> attach.run()));
        add(host, bar, key(host, p, "Recent", "Files changed lately in this folder", v -> recent.run()));
        add(host, bar, pad);
        for (String piece : ConsoleLogic.SNIPPETS) {
            add(host, bar, key(host, p, piece, "Insert " + piece, v -> {
                Editable e = input.getText();
                int s = input.getSelectionStart();
                int t = input.getSelectionEnd();
                if (s < 0 || t < 0) s = t = e.length();
                e.replace(Math.min(s, t), Math.max(s, t), piece);
            }));
        }
        scroll.addView(bar, new ViewGroup.LayoutParams(-2, -2));
        return scroll;
    }

    private static Button key(Activity host, Palette p, String label, String description, android.view.View.OnClickListener tap) {
        Button b = UiKit.button(host, p, label, UiKit.PLAIN, tap);
        b.setMinWidth(UiKit.dp(host, 44));
        b.setPadding(UiKit.dp(host, 10), 0, UiKit.dp(host, 10), 0);
        b.setContentDescription(description);
        b.setTypeface(android.graphics.Typeface.MONOSPACE);
        return b;
    }

    private static void add(Activity host, LinearLayout bar, Button b) {
        bar.addView(b, UiKit.lp(-2, -2, 0, 0, UiKit.dp(host, 6), 0));
    }
}
