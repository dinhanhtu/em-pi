package us.ninosh.empi;

import android.app.Activity;
import android.app.AlertDialog;
import android.view.View;
import android.widget.Button;

import java.util.ArrayList;
import java.util.List;

/** What can be changed on one task of the plan: skip it, move it to another stage, give it another pane (web Monitor.tsx LineEdit). */
final class MonitorLineEdit {
    private MonitorLineEdit() {}

    /** `act.edit` gets the line and the JSON field to change. */
    static View row(Activity host, Palette p, MonitorPlan.Line l, int stages, List<MonitorLogic.Pane> panes, MonitorPlanView.Actions act) {
        Button skip = UiKit.button(host, p, l.skip ? "Skipped" : "Skip", UiKit.PLAIN, v -> act.edit(l, "\"skip\":" + !l.skip));
        skip.setContentDescription((l.skip ? "Include " : "Skip ") + l.task);
        Button stage = UiKit.button(host, p, "Stage " + l.stage + " \u25be", UiKit.PLAIN, v -> chooseStage(host, l, stages, act));
        stage.setContentDescription("Stage of " + l.task + ", now " + l.stage);
        Button pane = UiKit.button(host, p, "Pane \u25be", UiKit.PLAIN, v -> choosePane(host, l, panes, act));
        pane.setContentDescription("Pane of " + l.task);
        return UiKit.bar(host, skip, stage, pane);
    }

    private static void chooseStage(Activity host, MonitorPlan.Line l, int stages, MonitorPlanView.Actions act) {
        String[] items = new String[stages];
        for (int i = 0; i < stages; i++) items[i] = "Stage " + MonitorPlanEdit.stageLabel(i + 1);
        new AlertDialog.Builder(host).setTitle(l.task).setSingleChoiceItems(items, l.stage - 1, (d, which) -> {
            d.dismiss();
            if (which + 1 != l.stage) act.edit(l, "\"stage\":" + (which + 1));
        }).show();
    }

    private static void choosePane(Activity host, MonitorPlan.Line l, List<MonitorLogic.Pane> panes, MonitorPlanView.Actions act) {
        List<String> names = new ArrayList<>();
        List<String> ids = new ArrayList<>();
        names.add("None yet");
        ids.add("");
        for (MonitorLogic.Pane pane : MonitorPlanEdit.assignable(panes)) {
            names.add(pane.name);
            ids.add(pane.id);
        }
        new AlertDialog.Builder(host).setTitle(l.task).setSingleChoiceItems(names.toArray(new String[0]), Math.max(0, ids.indexOf(l.paneId)), (d, which) -> {
            d.dismiss();
            if (!ids.get(which).equals(l.paneId)) act.edit(l, MonitorPlanEdit.paneField(which == 0 ? null : ids.get(which)));
        }).show();
    }
}
