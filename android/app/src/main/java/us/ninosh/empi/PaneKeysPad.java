package us.ninosh.empi;

import android.app.Activity;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;

import java.util.function.Consumer;
import java.util.function.UnaryOperator;

/** The key pad (web .key-pad): the keys a prompt needs in a 3-column grid, big enough to hit one-handed. */
final class PaneKeysPad {
    private PaneKeysPad() {}

    static View create(Activity host, Palette p, UnaryOperator<String> resolve, Consumer<String> send) {
        LinearLayout grid = UiKit.column(host);
        grid.setContentDescription("Key pad");
        grid.setGravity(Gravity.CENTER_HORIZONTAL);
        LinearLayout row = null;
        PaneKeysLogic.Key[] keys = PaneKeysLogic.PAD;
        for (int i = 0; i < keys.length; i++) {
            if (i % 3 == 0) {
                row = UiKit.row(host);
                grid.addView(row, UiKit.lp(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT, 0, i == 0 ? 0 : UiKit.dp(host, 3), 0, 0));
            }
            LinearLayout.LayoutParams cell = UiKit.lp(UiKit.dp(host, 42), UiKit.dp(host, 36), i % 3 == 0 ? 0 : UiKit.dp(host, 3), 0, 0, 0);
            if (keys[i].key.isEmpty()) {
                row.addView(new View(host), cell);
                continue;
            }
            Button b = PaneKeysButtons.key(host, p, keys[i].label, keys[i].name);
            b.setMinWidth(0);
            b.setMinimumWidth(0);
            b.setMinHeight(0);
            b.setMinimumHeight(0);
            b.setPadding(0, 0, 0, 0);
            b.setTextSize(15);
            PaneKeysButtons.press(b, keys[i].key, resolve, send);
            row.addView(b, cell);
        }
        return grid;
    }
}
