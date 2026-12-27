package us.ninosh.empi;

import android.app.Activity;
import android.text.TextUtils;
import android.view.Gravity;
import android.view.View;
import android.widget.LinearLayout;
import android.widget.TextView;

/** The status chip and its line for a pane with no steward (web/src/ui/PaneStatusBar.tsx). */
final class PaneStewStatusBar {
    private final Activity host;
    private final LinearLayout root;
    private Palette p;
    private String status = "";
    private long since;
    private long runStart;

    PaneStewStatusBar(Activity host, Palette p) {
        this.host = host;
        this.p = p;
        root = UiKit.column(host);
        draw();
    }

    View view() {
        return root;
    }

    /** `since` is when the output was last seen to change and `runStart` when the run began, each 0 when unknown. */
    void update(String status, long since, long runStart) {
        this.status = status == null ? "" : status;
        this.since = since;
        this.runStart = runStart;
        draw();
    }

    void relook(Palette next) {
        p = next;
        draw();
    }

    private void draw() {
        root.removeAllViews();
        root.setBackgroundColor(p.surface);
        root.setVisibility(status.isEmpty() ? View.GONE : View.VISIBLE);
        if (status.isEmpty()) return;
        LinearLayout row = UiKit.row(host);
        row.setGravity(Gravity.CENTER_VERTICAL);
        int down = PaneMini.dp(host, 8, 4);
        row.setPadding(UiKit.dp(host, 12), down, UiKit.dp(host, 12), down);
        row.addView(PaneStewUi.statusChip(host, p, status), UiKit.lp(-2, -2, 0, 0, UiKit.dp(host, 8), 0));
        String hint = PaneStewLogic.statusHint(status, since, runStart, System.currentTimeMillis());
        TextView line = UiKit.text(host, hint, 12, p.muted, false);
        line.setSingleLine();
        line.setEllipsize(TextUtils.TruncateAt.END);
        row.addView(line);
        root.addView(row);
        View rule = new View(host);
        rule.setBackgroundColor(p.border);
        root.addView(rule, new LinearLayout.LayoutParams(-1, 1));
    }
}
