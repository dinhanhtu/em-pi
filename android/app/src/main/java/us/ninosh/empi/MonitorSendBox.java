package us.ninosh.empi;

import android.app.Activity;
import android.app.AlertDialog;
import android.view.View;
import android.widget.AdapterView;
import android.widget.ArrayAdapter;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.Spinner;
import android.widget.TextView;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

/**
 * Send for one pane of the plan: the model and Claude account to implement with, the question, and what came of it
 * (web Monitor.tsx WorkCard). Kept between draws, so the chosen model and account survive them.
 */
final class MonitorSendBox {
    private final Activity host;
    private final Palette p;
    private final String paneId;
    private final TextView who;
    private final LinearLayout fields;
    private final BulkModelField model;
    private final TextView pinTitle;
    private final Spinner pin;
    private final List<String> pinValues = new ArrayList<>();
    private final List<String> pinLabels = new ArrayList<>();
    private boolean open;
    private int picked;
    /** Empty, "sending", "sent", or the words of what went wrong. */
    private String state = "";

    MonitorSendBox(Activity host, Palette p, String paneId) {
        this.host = host;
        this.p = p;
        this.paneId = paneId;
        who = UiKit.text(host, "", 12, p.muted, false);
        who.setVisibility(View.GONE);
        fields = UiKit.column(host);
        fields.setVisibility(View.GONE);
        model = new BulkModelField(host, p, "Implement with (optional)", "keep the pane's model", () -> {});
        fields.addView(model.view, UiKit.wide(host, 6));
        pinTitle = UiKit.text(host, "Claude account (optional)", 13, p.muted, true);
        pin = new Spinner(host);
        pin.setContentDescription("Claude account to implement with");
        pin.setOnItemSelectedListener(new AdapterView.OnItemSelectedListener() {
            @Override
            public void onItemSelected(AdapterView<?> parent, View v, int position, long id) {
                picked = position;
            }

            @Override
            public void onNothingSelected(AdapterView<?> parent) {}
        });
        fields.addView(pinTitle, UiKit.wide(host, 8));
        fields.addView(pin);
        showPins(null);
        loadAccount();
    }

    /** Puts this pane's part of the card under its tasks: who works on it, the options, Send and its outcome. */
    void attach(LinearLayout card, MonitorPlan.Work w, String day, MonitorPlanView.Actions act) {
        MonitorPlanView.adopt(card, who, UiKit.wide(host, 6));
        boolean sent = "sent".equals(state);
        boolean sending = "sending".equals(state);
        if (!sent) MonitorPlanView.adopt(card, fields, UiKit.wide(host, 4));
        if (sent) {
            card.addView(UiKit.text(host, "Sent to " + w.pane + ".", 13, p.ok, false), UiKit.wide(host, 8));
            return;
        }
        Button send = UiKit.button(host, p, sending ? "Sending\u2026" : "Send to " + w.pane, UiKit.PRIMARY, v -> act.send(w, day));
        send.setEnabled(!sending && !w.allSkipped());
        Button opts = UiKit.button(host, p, optionsLabel(), UiKit.PLAIN, v -> {
            open = !open;
            fields.setVisibility(open ? View.VISIBLE : View.GONE);
            String label = optionsLabel();
            ((Button) v).setText(label);
        });
        fields.setVisibility(open ? View.VISIBLE : View.GONE);
        card.addView(UiKit.bar(host, send, opts), UiKit.wide(host, 8));
        if (!state.isEmpty() && !sending) card.addView(UiKit.text(host, state, 13, p.bad, false), UiKit.wide(host, 4));
    }

    private String optionsLabel() {
        return (pinValues.size() > 1 ? "Model \u00b7 Account" : "Model") + (open ? " \u25b4" : " \u25be");
    }

    /** Asks, then types the plan into the pane, after the model and account when chosen. `redraw` runs on each change of state. */
    void send(MonitorPlan.Work w, String day, Runnable redraw) {
        String via = model.value().trim();
        String account = picked > 0 ? pinValues.get(picked) : "";
        String label = picked > 0 ? pinLabels.get(picked) : "";
        new AlertDialog.Builder(host).setMessage(MonitorPlanEdit.confirm(w.pane, via, label))
            .setPositiveButton("Send", (dlg, x) -> {
                state = "sending";
                redraw.run();
                List<String[]> steps = MonitorPlanEdit.sendSteps(paneId, via, account, MonitorPlanText.sendText(w, MonitorPlanText.dayLabel(day)));
                Bg.run(host, () -> {
                    for (String[] s : steps) NativeApi.post(host, s[0], s[1]);
                    return "";
                }, (v, e) -> {
                    state = e == null ? "sent" : GitLogic.words(e);
                    redraw.run();
                });
            })
            .setNegativeButton("Cancel", null).show();
    }

    private void loadAccount() {
        Bg.run(host, () -> new JSONObject(NativeApi.get(host, "/api/panes/" + GitLogic.enc(paneId) + "/account")), (a, e) -> {
            // the account is only a choice offered: without it the pane's own is kept
            if (a == null) return;
            String line = PaneHeadAccount.who(a);
            who.setText(line);
            who.setVisibility(line.isEmpty() ? View.GONE : View.VISIBLE);
            showPins(a.optJSONArray("pinChoices"));
        });
    }

    private void showPins(JSONArray choices) {
        pinValues.clear();
        pinLabels.clear();
        List<String> names = new ArrayList<>();
        pinValues.add("");
        pinLabels.add("");
        names.add("keep the pane's account");
        for (int i = 0; choices != null && i < choices.length(); i++) {
            JSONObject c = choices.optJSONObject(i);
            if (c == null) continue;
            pinValues.add(c.optString("value"));
            pinLabels.add(c.optString("label"));
            names.add(c.optString("label") + PaneStewLogic.pinLeft(c.optJSONArray("windows")));
        }
        boolean any = pinValues.size() > 1;
        pinTitle.setVisibility(any ? View.VISIBLE : View.GONE);
        pin.setVisibility(any ? View.VISIBLE : View.GONE);
        pin.setAdapter(new ArrayAdapter<>(host, android.R.layout.simple_spinner_dropdown_item, names));
        picked = Math.min(picked, names.size() - 1);
        pin.setSelection(picked, false);
    }
}
