package us.ninosh.empi;

import android.app.Activity;
import android.graphics.Typeface;
import android.text.TextUtils;
import android.view.View;
import android.widget.LinearLayout;
import android.widget.TextView;

/** The command or diff a dialog would run, in monospace; a long one shows its first lines and opens on a tap. */
final class ApprovalDetailView {
    private static final int SHORT_LINES = 8;

    private ApprovalDetailView() {}

    static View create(Activity host, Palette p, ApprovalInfo approval) {
        LinearLayout box = UiKit.column(host);
        TextView detail = UiKit.text(host, approval.detail, 12, p.text, false);
        detail.setTypeface(Typeface.MONOSPACE);
        detail.setBackground(UiKit.shape(host, Palette.mix(p.bg, p.surface, p.dark ? 0.55f : 0f), p.border, 1, 8));
        int h = UiKit.dp(host, 10);
        int v = UiKit.dp(host, 8);
        detail.setPadding(h, v, h, v);
        detail.setEllipsize(TextUtils.TruncateAt.END);
        box.addView(detail);
        if (!approval.longDetail()) return box;
        TextView more = UiKit.text(host, "", 12, p.accentText, true);
        more.setPadding(0, UiKit.dp(host, 6), 0, UiKit.dp(host, 6));
        boolean[] open = new boolean[1];
        Runnable fit = () -> {
            detail.setMaxLines(open[0] ? Integer.MAX_VALUE : SHORT_LINES);
            more.setText(open[0] ? "Show less" : "Show all");
        };
        View.OnClickListener toggle = x -> {
            open[0] = !open[0];
            fit.run();
        };
        detail.setOnClickListener(toggle);
        more.setOnClickListener(toggle);
        box.addView(more);
        fit.run();
        return box;
    }
}
