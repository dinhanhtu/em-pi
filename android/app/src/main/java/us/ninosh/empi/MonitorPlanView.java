package us.ninosh.empi;

import android.app.Activity;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

/** The plan half of the Monitor screen: the day's plan, its run order, one card per pane with its tasks and Send, and the automatic run (web Monitor.tsx PlanSection). */
final class MonitorPlanView {
    interface Actions {
        void planNow();

        void auto(boolean start);

        void skip(MonitorPlan.Line line, boolean skip);

        /** Types the pane's part of the plan into it, after a question. */
        void send(MonitorPlan.Work work, String day);

        /** The plan's settings, the pane scope and the model and account choices stay on the dashboard page. */
        void openWeb();
    }

    private MonitorPlanView() {}

    static LinearLayout build(Activity host, Palette p, MonitorPlan.State s, long now, Actions act, View talk) {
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
        box.addView(UiKit.button(host, p, "Plan settings on the dashboard", UiKit.PLAIN, v -> act.openWeb()), UiKit.wide(host, 6));
        String autoLine = autoLine(s);
        if (!autoLine.isEmpty()) box.addView(UiKit.text(host, autoLine, 13, "stopped".equals(s.autoState) ? p.bad : p.muted, false), UiKit.wide(host, 6));
        if (plan == null) return box;
        for (String run : MonitorPlanText.stageRuns(plan.lines)) box.addView(UiKit.text(host, "\u2022 " + run, 12, p.muted, false), UiKit.wide(host, 2));
        for (MonitorPlan.Work w : MonitorPlan.byPane(plan.lines)) box.addView(card(host, p, w, plan.day, act), UiKit.wide(host, 8));
        // the talk box outlives the draws: the last plan box still holds it
        if (talk.getParent() instanceof ViewGroup) ((ViewGroup) talk.getParent()).removeView(talk);
        box.addView(talk, UiKit.wide(host, 12));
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

    private static View card(Activity host, Palette p, MonitorPlan.Work w, String day, Actions act) {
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
            Button skip = UiKit.button(host, p, l.skip ? "Skipped" : "Skip", UiKit.PLAIN, v -> act.skip(l, !l.skip));
            skip.setContentDescription((l.skip ? "Include " : "Skip ") + l.task);
            card.addView(skip, UiKit.wide(host, 4));
        }
        if (w.paneId.isEmpty()) {
            card.addView(UiKit.text(host, "No pane fits these: open one for the project.", 12, p.muted, false), UiKit.wide(host, 8));
        } else {
            Button send = UiKit.button(host, p, "Send to " + w.pane, UiKit.PRIMARY, v -> act.send(w, day));
            send.setEnabled(!w.allSkipped());
            card.addView(send, UiKit.wide(host, 8));
        }
        return card;
    }
}
