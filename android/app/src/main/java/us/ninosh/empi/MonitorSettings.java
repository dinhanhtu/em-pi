package us.ninosh.empi;

import android.app.Activity;
import android.app.TimePickerDialog;
import android.content.res.ColorStateList;
import android.widget.Button;
import android.widget.CheckBox;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.util.List;
import java.util.function.Consumer;

/**
 * The plan's settings (web Monitor.tsx): which panes it is written for, the model, and whether and when it is written
 * every day. Kept between draws so what is being typed survives them; the form is filled from the server once.
 */
final class MonitorSettings {
    final LinearLayout view;
    private final Activity host;
    private final Palette p;
    private final Consumer<List<String>> onScope;
    private final LinearLayout scope;
    private final BulkModelField model;
    private final CheckBox enabled;
    private final CheckBox notify;
    private final Button time;
    private final TextView note;
    private String hhmm = "17:30";
    private String tz = "";
    private boolean loaded;
    private boolean clicked;
    private MonitorPlan.Settings server;

    /** `onScope` gets null for every pane, or the panes. */
    MonitorSettings(Activity host, Palette p, Runnable onSave, Runnable onClose, Consumer<List<String>> onScope) {
        this.host = host;
        this.p = p;
        this.onScope = onScope;
        view = UiKit.column(host);
        view.setBackground(UiKit.shape(host, p.surface, p.border, 1, 12));
        int pad = UiKit.dp(host, 12);
        view.setPadding(pad, pad, pad, pad);
        scope = UiKit.column(host);
        view.addView(scope);
        model = new BulkModelField(host, p, "Plan with (optional)", "omp's own default", true, this::edited);
        view.addView(model.view, UiKit.wide(host, 8));
        enabled = box("Write it every day");
        view.addView(enabled, UiKit.wide(host, 6));
        time = UiKit.button(host, p, "", UiKit.PLAIN, v -> pickTime());
        view.addView(time, UiKit.wide(host, 4));
        notify = box("Notify me when it is ready");
        view.addView(notify, UiKit.wide(host, 4));
        Button save = UiKit.button(host, p, "Save", UiKit.PRIMARY, v -> {
            clicked = true;
            onSave.run();
        });
        view.addView(UiKit.bar(host, save, UiKit.button(host, p, "Close", UiKit.PLAIN, v -> onClose.run())), UiKit.wide(host, 10));
        note = UiKit.text(host, "Saved.", 12, p.muted, false);
        view.addView(note, UiKit.wide(host, 4));
        setTime(hhmm);
    }

    /** Fills the form on the first call; the pane scope always follows the server, since a tick is saved at once. */
    void update(MonitorPlan.Settings s, List<MonitorLogic.Pane> panes) {
        server = s;
        tz = s.tz;
        if (!loaded) {
            loaded = true;
            model.set(s.model);
            enabled.setChecked(s.enabled);
            notify.setChecked(s.notify);
            setTime(s.time);
        }
        drawScope(s.paneIds, panes);
        clicked = clicked && same();
        note.setVisibility(clicked ? android.view.View.VISIBLE : android.view.View.GONE);
    }

    /** While a plan is being written the model cannot be changed. */
    void busy(boolean on) {
        model.enable(!on);
    }

    String json() {
        return MonitorPlanEdit.settingsJson(enabled.isChecked(), hhmm, tz, notify.isChecked(), model.value());
    }

    /** The model in the box differs from the saved one: it is saved before the plan is written, as the web page does. */
    boolean modelChanged() {
        return loaded && !model.value().trim().equals(server.model);
    }

    private boolean same() {
        return server != null && server.enabled == enabled.isChecked() && server.notify == notify.isChecked()
            && server.time.equals(hhmm) && server.model.equals(model.value().trim());
    }

    private void edited() {
        clicked = false;
        note.setVisibility(android.view.View.GONE);
    }

    private CheckBox box(String label) {
        CheckBox c = new CheckBox(host);
        c.setText(label);
        c.setTextSize(14);
        c.setTextColor(p.text);
        c.setButtonTintList(ColorStateList.valueOf(p.accent));
        c.setOnClickListener(v -> edited());
        return c;
    }

    private void setTime(String value) {
        hhmm = value;
        String label = "At " + value;
        time.setText(label);
        time.setContentDescription("Time the plan is written, " + value);
    }

    private void pickTime() {
        int[] t = MonitorPlanEdit.parseTime(hhmm);
        new TimePickerDialog(host, (v, h, m) -> {
            setTime(MonitorPlanEdit.time(h, m));
            edited();
        }, t[0], t[1], true).show();
    }

    private void drawScope(List<String> chosen, List<MonitorLogic.Pane> panes) {
        scope.removeAllViews();
        // with one pane there is nothing to choose
        if (panes.size() < 2) return;
        scope.addView(UiKit.text(host, "Plan for these panes", 13, p.muted, true));
        List<String> live = MonitorPlanEdit.live(chosen, panes);
        for (MonitorLogic.Pane pane : panes) {
            CheckBox c = box(pane.name + (pane.folder.isEmpty() ? "" : "  \u00b7  " + pane.folder));
            c.setChecked(MonitorPlanEdit.on(live, pane.id));
            c.setOnClickListener(v -> {
                List<String> next = MonitorPlanEdit.flip(chosen, panes, pane.id);
                // at least one pane stays
                if (next != null && next.isEmpty()) c.setChecked(true);
                else onScope.accept(next);
            });
            scope.addView(c);
        }
    }
}
