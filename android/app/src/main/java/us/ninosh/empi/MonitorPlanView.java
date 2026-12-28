package us.ninosh.empi;

import android.app.Activity;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.util.List;

/** The plan half of the Monitor screen: the day's plan, its run order, one card per pane with its tasks and Send, and the automatic run (web Monitor.tsx PlanSection). */
final class MonitorPlanView {
    interface Actions {
        void planNow();

        void auto(boolean start);

        /** Changes one task of the saved plan; `field` is the JSON to set on it, like "skip":true. */
        void edit(MonitorPlan.Line line, String field);

        /** Types the pane's part of the plan into it, after a question. */
        void send(MonitorPlan.Work work, String day);

        /** The panes the day is made of, which a task can be given. */
        List<MonitorLogic.Pane> panes();

        /** The Send options of one pane of the plan. */
        MonitorSendBox box(String paneId);

        void toggleSettings();

        /** The settings form, or null while it is closed. */
        View settings();

        View talk();
    }

    private MonitorPlanView() {}

    /** Puts a view that outlives the draws under `box`: the last draw's box still holds it. */
    static void adopt(LinearLayout box, View v, LinearLayout.LayoutParams lp) {
        if (v.getParent() instanceof ViewGroup) ((ViewGroup) v.getParent()).removeView(v);
        box.addView(v, lp);
    }

    static LinearLayout build(Activity host, Palette p, MonitorPlan.State s, long now, Actions act) {
        LinearLayout box = UiKit.column(host);
        MonitorPlan.Plan plan = s.plan;
        box.addView(UiKit.text(host, plan == null ? "Plan" : "Plan for " + MonitorPlanText.dayLabel(plan.day), 16, p.text, true));
        if (plan != null) box.addView(UiKit.text(host, MonitorPlanText.summary(plan, now), 12, p.muted, false), UiKit.wide(host, 2));
        if (plan != null && !plan.summary.isEmpty()) box.addView(UiKit.text(host, plan.summary, 14, p.text, false), UiKit.wide(host, 6));
        if (plan == null && !s.working) box.addView(UiKit.text(host, "No plan yet. It is written each day, or tap Plan now.", 13, p.muted, false), UiKit.wide(host, 4));
        if (s.working) box.addView(UiKit.text(host, "Writing the plan\u2026", 13, p.muted, false), UiKit.wide(host, 4));
        if (!s.failure.isEmpty()) box.addView(UiKit.text(host, s.failure, 13, p.bad, false), UiKit.wide(host, 4));
        Button planBtn = UiKit.button(host, p, plan == null ? "Plan now" : "Plan again", UiKit.PRIMARY, v -> act.planNow());
        planBtn.setEnabled(!s.busy());
        Button auto = s.autoOn()
            ? UiKit.button(host, p, "Stop auto run", UiKit.PLAIN, v -> act.auto(false))
            : UiKit.button(host, p, "Plan and run automatically", UiKit.PLAIN, v -> act.auto(true));
        auto.setEnabled(s.autoOn() || !s.working);
        box.addView(UiKit.bar(host, planBtn, auto), UiKit.wide(host, 8));
        View form = act.settings();
        box.addView(UiKit.button(host, p, form == null ? "Plan settings \u25be" : "Plan settings \u25b4", UiKit.PLAIN, v -> act.toggleSettings()), UiKit.wide(host, 6));
        if (form != null) adopt(box, form, UiKit.wide(host, 6));
        String autoLine = autoLine(s);
        if (!autoLine.isEmpty()) box.addView(UiKit.text(host, autoLine, 13, "stopped".equals(s.autoState) ? p.bad : p.muted, false), UiKit.wide(host, 6));
        if (plan == null) return box;
        for (String run : MonitorPlanText.stageRuns(plan.lines)) box.addView(UiKit.text(host, "\u2022 " + run, 12, p.muted, false), UiKit.wide(host, 2));
        int stages = MonitorPlanEdit.stages(plan.lines);
        for (MonitorPlan.Work w : MonitorPlan.byPane(plan.lines)) box.addView(card(host, p, w, plan.day, stages, act), UiKit.wide(host, 8));
        adopt(box, act.talk(), UiKit.wide(host, 12));
        return box;
    }

    /** What the automatic run is doing now; empty when it is off. */
    static String autoLine(MonitorPlan.State s) {
        switch (s.autoState) {
            case "planning":
                return "Auto run: writing the plan\u2026";
            case "running":
                return "Auto run: stage " + s.autoStage + " is going.";
            case "stopped":
                return "Auto run stopped. " + s.autoMessage;
            case "done":
                return "Auto run finished. " + s.autoMessage;
            default:
                return "";
        }
    }

    private static View card(Activity host, Palette p, MonitorPlan.Work w, String day, int stages, Actions act) {
        LinearLayout card = UiKit.column(host);
        card.setBackground(UiKit.shape(host, p.surface, p.border, 1, 12));
        int pad = UiKit.dp(host, 12);
        card.setPadding(pad, pad - UiKit.dp(host, 2), pad, pad - UiKit.dp(host, 2));
        LinearLayout head = UiKit.row(host);
        head.setGravity(Gravity.CENTER_VERTICAL);
        LinearLayout.LayoutParams grow = UiKit.lp(0, -2, 0, 0, 0, 0);
        grow.weight = 1;
        head.addView(UiKit.text(host, w.pane, 14, p.text, true), grow);
        head.addView(UiKit.text(host, MonitorPlanText.hours(w.minutes), 12, p.muted, false));
        card.addView(head);
        for (MonitorPlan.Line l : w.lines) {
            card.addView(UiKit.text(host, l.task, 14, l.skip ? p.muted : p.text, false), UiKit.wide(host, 8));
            TextView sub = UiKit.text(host, MonitorPlanText.lineSub(l), 12, l.paneId.isEmpty() && !l.skip ? p.bad : p.muted, false);
            card.addView(sub, UiKit.wide(host, 2));
            card.addView(MonitorLineEdit.row(host, p, l, stages, act.panes(), act), UiKit.wide(host, 4));
        }
        if (w.paneId.isEmpty()) {
            card.addView(UiKit.text(host, "No pane fits these: open one for the project.", 12, p.muted, false), UiKit.wide(host, 8));
        } else {
            act.box(w.paneId).attach(card, w, day, act);
        }
        return card;
    }
}
