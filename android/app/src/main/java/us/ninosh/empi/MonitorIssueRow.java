package us.ninosh.empi;

import android.app.Activity;
import android.view.Gravity;
import android.view.View;
import android.widget.LinearLayout;

import java.util.function.Consumer;

/** One thing to settle today; a tap opens the pane it is about. */
final class MonitorIssueRow {
    private MonitorIssueRow() {}

    static View build(Activity host, Palette p, MonitorLogic.Issue i, Consumer<String> openPane) {
        LinearLayout card = UiKit.row(host);
        card.setGravity(Gravity.CENTER_VERTICAL);
        card.setBackground(p.k <= 0 ? UiKit.shape(host, p.surface, i.high ? p.bad : p.border, 1, 12) : UiKit.glow(host, p, i.high ? p.bad : p.amber, i.high ? 0.22f : 0.10f, 16));
        int pad = UiKit.dp(host, 12);
        card.setPadding(pad, pad - UiKit.dp(host, 2), pad, pad - UiKit.dp(host, 2));
        card.setMinimumHeight(UiKit.dp(host, 48));
        card.addView(UiKit.text(host, i.text, 14, p.text, false));
        if (PaneIds.valid(i.paneId)) {
            card.setClickable(true);
            card.setContentDescription("Open the pane: " + i.text);
            card.setOnClickListener(v -> openPane.accept(i.paneId));
        }
        return card;
    }
}
