package us.ninosh.empi;

import android.app.Activity;
import android.app.Dialog;
import android.graphics.Color;
import android.graphics.drawable.ColorDrawable;
import android.view.Gravity;
import android.view.ViewGroup;
import android.view.Window;
import android.widget.LinearLayout;

import java.util.function.Consumer;

/** The page's confirm dialog (useAsk in ui/AskBox.tsx): a question with No and a primary action button. */
final class AskConfirm {
    private static final int WIDTH_DP = 352;

    private AskConfirm() {}

    /**
     * Asks `question`; `result` runs once with true for the action button and false for No, Back, a tap outside or the
     * dialog going away.
     */
    static void show(Activity host, Palette p, String question, String action, Consumer<Boolean> result) {
        Dialog d = new Dialog(host);
        d.requestWindowFeature(Window.FEATURE_NO_TITLE);
        boolean[] settled = new boolean[1];
        Consumer<Boolean> settle = yes -> {
            if (settled[0]) return;
            settled[0] = true;
            result.accept(yes);
        };
        LinearLayout box = UiKit.column(host);
        int pad = UiKit.dp(host, 16);
        box.setPadding(pad, pad, pad, pad);
        box.setBackground(UiKit.shape(host, p.surface, p.border, 1, 16));
        box.addView(UiKit.text(host, question, 15, p.text, false));
        LinearLayout buttons = UiKit.row(host);
        buttons.setGravity(Gravity.END | Gravity.CENTER_VERTICAL);
        buttons.addView(UiKit.button(host, p, "No", UiKit.PLAIN, v -> {
            settle.accept(false);
            d.dismiss();
        }));
        buttons.addView(UiKit.button(host, p, action, UiKit.PRIMARY, v -> {
            settle.accept(true);
            d.dismiss();
        }), UiKit.lp(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT, UiKit.dp(host, 8), 0, 0, 0));
        box.addView(buttons, UiKit.wide(host, 14));
        d.setContentView(box);
        d.setCanceledOnTouchOutside(true);
        d.setOnDismissListener(x -> settle.accept(false));
        Window w = d.getWindow();
        if (w != null) {
            w.setBackgroundDrawable(new ColorDrawable(Color.TRANSPARENT));
            w.setDimAmount(0.45f);
        }
        d.show();
        if (w != null) {
            int room = host.getResources().getDisplayMetrics().widthPixels - UiKit.dp(host, 32);
            w.setLayout(Math.min(room, UiKit.dp(host, WIDTH_DP)), ViewGroup.LayoutParams.WRAP_CONTENT);
        }
    }
}
