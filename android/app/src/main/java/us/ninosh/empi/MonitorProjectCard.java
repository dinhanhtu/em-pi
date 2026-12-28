package us.ninosh.empi;

import android.app.Activity;
import android.view.Gravity;
import android.view.View;
import android.widget.LinearLayout;

import java.util.Map;
import java.util.function.Consumer;

/** One project of the day: how many of its panes work, wait or idle, its board, and a tappable row per pane with what its agent did lately. */
final class MonitorProjectCard {
    private MonitorProjectCard() {}

    /** `live` is GET /api/panes by id: the activity strip is drawn from it, and a pane missing from it shows none. */
    static View build(Activity host, Palette p, MonitorLogic.Project pr, MonitorLogic.Day day, Map<String, PaneInfo> live, long now, Consumer<String> openPane) {
        LinearLayout card = UiKit.column(host);
        card.setBackground(UiKit.shape(host, p.surface, p.border, 1, 12));
        int pad = UiKit.dp(host, 12);
        card.setPadding(pad, pad - UiKit.dp(host, 2), pad, pad - UiKit.dp(host, 2));
        LinearLayout head = UiKit.row(host);
        head.setGravity(Gravity.CENTER_VERTICAL);
        LinearLayout.LayoutParams grow = UiKit.lp(0, -2, 0, 0, 0, 0);
        grow.weight = 1;
        head.addView(UiKit.text(host, pr.name, 14, p.text, true), grow);
        head.addView(UiKit.text(host, MonitorLogic.projectPanes(pr), 12, p.muted, false));
        card.addView(head);
        String board = MonitorLogic.projectBoard(pr);
        if (board != null) card.addView(UiKit.text(host, board, 12, p.muted, false), UiKit.wide(host, 2));
        for (MonitorLogic.Pane pane : day.panes) {
            if (!pane.folder.equals(pr.name)) continue;
            card.addView(row(host, p, pane, openPane), UiKit.wide(host, 6));
            PaneInfo info = live.get(pane.id);
            if (info == null) continue;
            PaneHeadActivity strip = new PaneHeadActivity(host, p);
            strip.update(info, now);
            card.addView(strip.view(), UiKit.wide(host, 4));
        }
        return card;
    }

    private static View row(Activity host, Palette p, MonitorLogic.Pane pane, Consumer<String> openPane) {
        LinearLayout row = UiKit.column(host);
        int hue = "attention".equals(pane.status) ? p.bad : "working".equals(pane.status) ? p.ok : p.border;
        row.setBackground(UiKit.shape(host, p.surface, hue, 1, 10));
        int pad = UiKit.dp(host, 10);
        row.setPadding(pad, pad / 2, pad, pad / 2);
        row.setMinimumHeight(UiKit.dp(host, 48));
        row.addView(UiKit.text(host, pane.name, 14, p.text, true));
        if (!pane.title.isEmpty()) row.addView(UiKit.text(host, pane.title, 13, p.text, false));
        row.addView(UiKit.text(host, MonitorLogic.paneSub(pane), 12, p.muted, false));
        if (PaneIds.valid(pane.id)) {
            row.setClickable(true);
            row.setContentDescription("Open the pane " + pane.name);
            row.setOnClickListener(v -> openPane.accept(pane.id));
        }
        return row;
    }
}
