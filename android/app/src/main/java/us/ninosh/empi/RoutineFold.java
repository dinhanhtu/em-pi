package us.ninosh.empi;

import android.app.Activity;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.util.List;

/** A "Plan (4 steps)" or "Steps (3)" fold on a routine card: a heading that opens and shuts its lines. */
final class RoutineFold {
    private RoutineFold() {}

    /** Opened or shut state is kept like the web's, per routine. */
    static void add(Activity host, Palette p, LinearLayout b, RoutineCards.Card c, boolean plan, RoutineGo go, Runnable redraw) {
        List<RoutineSteps.Row> rows = plan ? c.plan : c.steps;
        if (rows.isEmpty()) return;
        String heading = plan ? RoutineSteps.planHeading(rows.size()) : "Steps (" + c.stepsCount + ")";
        String prefKey = "em-pi.inbox." + c.name + (plan ? ".plan" : ".steps");
        boolean open = PaneListPrefs.flag(host, prefKey, false);
        b.addView(UiKit.button(host, p, heading + (open ? " \u25b4" : " \u25be"), UiKit.PLAIN, v -> {
            PaneListPrefs.setFlag(host, prefKey, !open);
            redraw.run();
        }), UiKit.wide(host, 6));
        if (!open) return;
        if (plan) {
            String mode = RoutineFlowView.modes(host, p, b, c, redraw);
            if (!mode.equals("list")) {
                RoutineFlowView.add(host, p, b, c, mode, go, redraw);
                return;
            }
        }
        for (RoutineSteps.Row r : rows) {
            TextView t = UiKit.text(host, r.text, 13, r.bad ? p.bad : p.muted, false);
            t.setTextIsSelectable(true);
            b.addView(t, UiKit.lp(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT, UiKit.dp(host, 10), UiKit.dp(host, 3), 0, 0));
        }
        if (!plan) RunExtras.add(host, p, b, c.name, c.runKey, go, redraw);
    }
}
