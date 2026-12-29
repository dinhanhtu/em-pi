package us.ninosh.empi;

import android.app.Activity;
import android.view.Gravity;
import android.view.View;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;

/** The four fixed tabs under the screens (web bottom nav): a line icon above a label, the open one in lime. */
final class BottomDock {
    static final int PANES = 0;
    static final int SESSIONS = 1;
    static final int TASKS = 2;
    static final int STATS = 3;

    private static final String[] LABEL = {"Panes", "Sessions", "Tasks", "Stats"};
    private static final int[] ICON = {R.drawable.ic_nav_panes, R.drawable.ic_nav_sessions, R.drawable.ic_nav_tasks, R.drawable.ic_nav_stats};

    interface Pick {
        void picked(int tab);
    }

    final LinearLayout view;

    /** `selected` is one of the tab constants; `panes` is how many panes wait for the person; `accent` colours the open tab. */
    BottomDock(Activity host, Palette p, int selected, int panes, int accent, Pick pick) {
        view = UiKit.row(host);
        view.setBackground(UiKit.shape(host, p.sheet, p.dark ? 0x33FFFFFF : p.border, 1, 24));
        int pad = UiKit.dp(host, 4);
        view.setPadding(pad, pad, pad, pad);
        for (int i = 0; i < LABEL.length; i++) {
            boolean on = i == selected;
            int tint = on ? accent : p.dockText;
            LinearLayout tab = UiKit.column(host);
            tab.setGravity(Gravity.CENTER);
            tab.setMinimumHeight(UiKit.dp(host, 52));
            tab.setBackground(on ? UiKit.shape(host, Palette.mix(accent, p.sheet, 0.16f), 0, 0, 18) : UiKit.ripple(host, p, null, false, 18));
            tab.setContentDescription(LABEL[i] + (i == PANES && panes > 0 ? ", " + panes + " waiting" : "") + (on ? ", open" : ""));
            tab.setClickable(true);
            int which = i;
            tab.setOnClickListener(v -> pick.picked(which));
            FrameLayout icon = new FrameLayout(host);
            icon.addView(NavGlyph.icon(host, ICON[i], tint, 22));
            if (i == PANES) {
                TextView count = NavGlyph.badge(host, Gravity.TOP | Gravity.END);
                ((FrameLayout.LayoutParams) count.getLayoutParams()).setMargins(0, -UiKit.dp(host, 4), -UiKit.dp(host, 8), 0);
                NavGlyph.count(count, panes);
                icon.addView(count);
            }
            tab.addView(icon, new LinearLayout.LayoutParams(UiKit.dp(host, 22), UiKit.dp(host, 22)));
            TextView label = UiKit.text(host, LABEL[i], 11, tint, on);
            label.setGravity(Gravity.CENTER);
            label.setPadding(0, UiKit.dp(host, 2), 0, 0);
            tab.addView(label);
            view.addView(tab, new LinearLayout.LayoutParams(0, -2, 1f));
        }
    }
}
