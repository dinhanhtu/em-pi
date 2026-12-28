package us.ninosh.empi;

import android.app.Activity;
import android.widget.LinearLayout;

/** What autopilot did, newest first: eight lines, then Show all (web AutopilotCard.tsx). */
final class AutopilotLog {
    private AutopilotLog() {}

    static void add(Activity host, Palette p, LinearLayout b, AutopilotState state, boolean showAll, Runnable toggle) {
        int shown = showAll ? state.log.size() : Math.min(AutopilotState.LOG_SHOWN, state.log.size());
        long now = System.currentTimeMillis();
        for (int i = 0; i < shown; i++) {
            AutopilotState.Entry e = state.log.get(i);
            LinearLayout head = UiKit.row(host);
            head.addView(UiKit.text(host, e.title, 14, p.text, true), new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));
            head.addView(UiKit.text(host, e.ago(now), 12, p.muted, false));
            b.addView(head, UiKit.wide(host, i == 0 ? 10 : 8));
            b.addView(UiKit.text(host, e.line(), 13, p.muted, false));
        }
        if (state.log.size() > AutopilotState.LOG_SHOWN) {
            b.addView(UiKit.button(host, p, showAll ? "Show fewer" : "Show all " + state.log.size(), UiKit.PLAIN, v -> toggle.run()), UiKit.wide(host, 8));
        }
    }
}
