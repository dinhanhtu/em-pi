package us.ninosh.empi;

import android.app.Activity;
import android.content.res.ColorStateList;
import android.text.Editable;
import android.text.TextWatcher;
import android.view.View;
import android.widget.Button;
import android.widget.CheckBox;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.function.Consumer;

/**
 * One question a routine asked (a gate). An open one shows its options as buttons, checkboxes or a text box; a closed one
 * is muted and says what was chosen. The card is reused across refreshes, so a half-made choice survives them.
 */
final class GateCard {
    interface Callbacks {
        /** An answer went through (or the question is gone): read the list again now. */
        void changed();
    }

    final Card card;
    private final Activity host;
    private final Palette p;
    private final Callbacks cb;
    private final TextView title;
    private final TextView sub;
    private final LinearLayout body;
    private String bodyText = "";
    private final GatePanes panes;
    private final GateSend send;
    private GateGitFold git;
    private final LinearLayout actions;
    private final TextView error;
    private GateInfo gate;
    private Boolean wasOpen;
    private boolean busy;
    private final Set<String> selected = new LinkedHashSet<>();
    // Re-applies a form's own rule to its Send button (the minimum of choices, the length of the text).
    private Runnable sync;

    GateCard(Activity host, Palette p, Callbacks cb, Consumer<String> openPane) {
        this.host = host;
        this.p = p;
        this.cb = cb;
        card = new Card(host);
        LinearLayout b = card.body;
        title = UiKit.text(host, "", 16, p.text, true);
        b.addView(title);
        sub = UiKit.text(host, "", 12, p.muted, false);
        b.addView(sub, UiKit.wide(host, 2));
        body = UiKit.column(host);
        b.addView(body, UiKit.wide(host, 8));
        send = new GateSend(host, p);
        b.addView(send.view(), UiKit.wide(host, 8));
        panes = new GatePanes(host, p, openPane);
        b.addView(panes.view(), UiKit.wide(host, 4));
        actions = UiKit.column(host);
        b.addView(actions, UiKit.wide(host, 8));
        error = UiKit.text(host, "", 13, p.bad, false);
        error.setVisibility(View.GONE);
        b.addView(error, UiKit.wide(host, 6));
    }

    /** `folder` is the routine's project (null for none); `live` the agents working in it; `all` every pane, for "Send to pane". */
    void update(GateInfo next, long now, String folder, GatePanes.Live live, List<PaneInfo> all) {
        gate = next;
        boolean open = next.open();
        title.setText(next.title);
        if (!next.body.equals(bodyText)) {
            bodyText = next.body;
            body.removeAllViews();
            OutputText.add(host, p, body, bodyText);
        }
        body.setVisibility(bodyText.isEmpty() ? View.GONE : View.VISIBLE);
        sub.setText(subLine(next, now, folder));
        send.update(next, all);
        panes.update(open ? live : GatePanes.NONE, now);
        // "commit and push?": what the project is at, as the web shows under the title, for a routine that has a project
        if (open && next.approve() && folder != null) {
            if (git == null) {
                git = new GateGitFold(host, p, next.routine);
                card.body.addView(git.view(), card.body.indexOfChild(sub) + 1);
            }
            git.refresh(now);
        }
        if (wasOpen == null || wasOpen != open) {
            wasOpen = open;
            card.style(p, open ? p.amber : p.ok, open ? 0.15f : 0.07f, false);
            card.setAlpha(open ? 1f : 0.6f);
            selected.clear();
            sync = null;
            error.setVisibility(View.GONE);
            actions.removeAllViews();
            if (open) buildActions();
        }
    }

    private static String subLine(GateInfo g, long now, String folder) {
        StringBuilder s = new StringBuilder(g.routine);
        if (folder != null) s.append(" \u00b7 ").append(InboxScope.projectName(folder));
        if (g.open()) {
            String asked = g.askedLabel(now);
            String left = g.expiresLabel(now);
            if (asked != null) s.append(" \u00b7 ").append(asked);
            if (left != null) s.append(" \u00b7 ").append(left);
        } else {
            s.append(" \u00b7 ").append(g.status);
            if (g.answered != null && !g.answered.equals(g.status)) s.append(" \u00b7 ").append(g.answered);
        }
        return s.toString();
    }

    private void buildActions() {
        if (gate.text) buildText();
        else if (gate.multi) buildMulti();
        else buildChoices();
    }

    private static String label(GateInfo.Option o) {
        return o.detail == null || o.detail.isEmpty() ? o.label : o.label + "\n" + o.detail;
    }

    /** A single choice answers at once, the way an Approve/Deny or OK question does. */
    private void buildChoices() {
        for (int i = 0; i < gate.options.size(); i++) {
            GateInfo.Option o = gate.options.get(i);
            int style = gate.approve() ? (i == 0 ? UiKit.PRIMARY : UiKit.DANGER) : gate.ack() ? UiKit.PRIMARY : UiKit.PLAIN;
            actions.addView(UiKit.button(host, p, label(o), style, v -> {
                Set<String> one = new LinkedHashSet<>();
                one.add(o.id);
                send(selectedJson(one));
            }), UiKit.wide(host, i == 0 ? 0 : 6));
        }
    }

    private void buildMulti() {
        Button send = UiKit.button(host, p, "", UiKit.PRIMARY, v -> send(selectedJson(selected)));
        sync = () -> {
            send.setText("Send " + selected.size() + " selected");
            send.setEnabled(!busy && gate.selectionValid(selected));
        };
        for (GateInfo.Option o : gate.options) {
            CheckBox c = new CheckBox(host);
            c.setText(label(o));
            c.setTextColor(p.text);
            c.setButtonTintList(ColorStateList.valueOf(p.accent));
            c.setMinHeight(UiKit.dp(host, 44));
            c.setOnCheckedChangeListener((view, on) -> {
                if (on) selected.add(o.id);
                else selected.remove(o.id);
                sync.run();
            });
            actions.addView(c);
        }
        actions.addView(send, UiKit.wide(host, 6));
        sync.run();
    }

    private void buildText() {
        GhostBox ghost = new GhostBox(host, p, gate.placeholder == null ? "" : gate.placeholder, true).checked();
        EditText field = ghost.field();
        TextView hint = UiKit.text(host, gate.textHint(""), 12, p.muted, false);
        Button send = UiKit.button(host, p, "Send", UiKit.PRIMARY, v -> send("{\"text\":" + Answers.quote(field.getText().toString().trim()) + "}"));
        sync = () -> {
            String typed = field.getText().toString();
            hint.setText(gate.textHint(typed));
            send.setEnabled(!busy && gate.textValid(typed));
        };
        sync.run();
        field.addTextChangedListener(new TextWatcher() {
            @Override
            public void beforeTextChanged(CharSequence s, int start, int count, int after) {}

            @Override
            public void onTextChanged(CharSequence s, int start, int before, int count) {}

            @Override
            public void afterTextChanged(Editable s) {
                sync.run();
            }
        });
        actions.addView(ghost.view());
        actions.addView(hint, UiKit.wide(host, 4));
        actions.addView(send, UiKit.wide(host, 6));
    }

    private static String selectedJson(Set<String> ids) {
        StringBuilder b = new StringBuilder("{\"selected\":[");
        for (String id : ids) b.append(b.charAt(b.length() - 1) == '[' ? "" : ",").append(Answers.quote(id));
        return b.append("]}").toString();
    }

    private void enable(boolean on) {
        for (int i = 0; i < actions.getChildCount(); i++) actions.getChildAt(i).setEnabled(on);
        if (on && sync != null) sync.run();
    }

    private void send(String json) {
        if (busy) return;
        busy = true;
        enable(false);
        error.setVisibility(View.GONE);
        Bg.run(host, () -> NativeApi.post(host, Answers.gatePath(gate.id), json), (value, e) -> {
            busy = false;
            if (e == null) {
                cb.changed();
                return;
            }
            String message = e.getMessage();
            error.setText(GateInfo.refusal(message));
            error.setVisibility(View.VISIBLE);
            if (GateInfo.gone(message)) {
                actions.removeAllViews();
                cb.changed();
            } else {
                enable(true);
            }
        });
    }
}
