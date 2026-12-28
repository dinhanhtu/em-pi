package us.ninosh.empi;

import android.app.Activity;
import android.graphics.Typeface;
import android.view.Gravity;
import android.view.View;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.util.function.Supplier;

/** A heading that opens and closes what is under it, like the web's details/summary; the body is made when it is first opened, so a long run of tool calls costs nothing until read. */
final class PaneTxFold {
    private PaneTxFold() {}

    static LinearLayout make(Activity host, CharSequence heading, float sp, int color, boolean mono, Supplier<View> body, boolean open) {
        LinearLayout box = UiKit.column(host);
        TextView head = UiKit.text(host, "", sp, color, false);
        if (mono) head.setTypeface(Typeface.MONOSPACE);
        head.setGravity(Gravity.CENTER_VERTICAL);
        head.setMinHeight(UiKit.dp(host, 44));
        box.addView(head, new LinearLayout.LayoutParams(-1, -2));
        View[] shown = new View[1];
        Runnable apply = () -> {
            boolean on = shown[0] != null && shown[0].getVisibility() == View.VISIBLE;
            head.setText((on ? "\u25be " : "\u25b8 ") + heading);
        };
        Runnable toggle = () -> {
            if (shown[0] == null) {
                shown[0] = body.get();
                box.addView(shown[0], new LinearLayout.LayoutParams(-1, -2));
            } else shown[0].setVisibility(shown[0].getVisibility() == View.VISIBLE ? View.GONE : View.VISIBLE);
            apply.run();
            PaneTxMarks.opened(box);
        };
        head.setOnClickListener(v -> toggle.run());
        if (open) toggle.run();
        else apply.run();
        return box;
    }
}
