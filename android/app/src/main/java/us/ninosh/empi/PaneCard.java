package us.ninosh.empi;

import android.app.Activity;
import android.graphics.Typeface;
import android.text.TextUtils;
import android.view.View;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;

/**
 * One pane of the Panes list. The same card object is updated on every refresh, so what is being typed into its message
 * box (and the keyboard) is not lost while the list changes under it.
 */
final class PaneCard {
    interface Callbacks {
        void open(String paneId);

        /** Something was sent or answered: read the list again now. */
        void changed();
    }

    final Card card;
    private final Activity host;
    private final Palette p;
    private final Callbacks cb;
    private final LinearLayout head;
    private final TextView title;
    private final LinearLayout sub;
    private final TextView prompt;
    private final LinearLayout approvalBox;
    private final LinearLayout yesNo;
    private final LinearLayout messageRow;
    private final EditText field;
    private final Button send;
    private final TextView error;
    private PaneInfo pane;
    private ApprovalInfo approval;
    private boolean busy;

    PaneCard(Activity host, Palette p, Callbacks cb) {
        this.host = host;
        this.p = p;
        this.cb = cb;
        card = new Card(host);
        LinearLayout b = card.body;

        LinearLayout info = UiKit.column(host);
        info.setOnClickListener(v -> cb.open(pane.id));
        head = UiKit.row(host);
        title = UiKit.text(host, "", 17, p.text, true);
        title.setSingleLine();
        title.setEllipsize(TextUtils.TruncateAt.END);
        head.addView(title, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));
        info.addView(head);
        sub = UiKit.row(host);
        info.addView(sub, UiKit.wide(host, 4));
        prompt = UiKit.text(host, "", 14, p.text, false);
        prompt.setMaxLines(3);
        prompt.setEllipsize(TextUtils.TruncateAt.END);
        info.addView(prompt, UiKit.wide(host, 6));
        b.addView(info);

        approvalBox = UiKit.column(host);
        b.addView(approvalBox, UiKit.wide(host, 8));
        yesNo = UiKit.row(host);
        yesNo.addView(UiKit.button(host, p, "Yes", UiKit.PRIMARY, v -> answer("yes")));
        yesNo.addView(UiKit.button(host, p, "No", UiKit.DANGER, v -> answer("no")), UiKit.lp(0, LinearLayout.LayoutParams.WRAP_CONTENT, UiKit.dp(host, 8), 0, 0, 0));
        b.addView(yesNo, UiKit.wide(host, 8));

        LinearLayout message = UiKit.row(host);
        field = UiKit.field(host, p, "", true);
        field.setMaxLines(4);
        message.addView(field, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));
        send = UiKit.button(host, p, "Send", UiKit.PLAIN, v -> message());
        message.addView(send, UiKit.lp(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT, UiKit.dp(host, 8), 0, 0, 0));
        b.addView(message, UiKit.wide(host, 8));
        error = UiKit.text(host, "", 13, p.bad, false);
        error.setVisibility(View.GONE);
        b.addView(error, UiKit.wide(host, 6));
        messageRow = message;
    }

    void update(PaneInfo next, ApprovalInfo open, long now) {
        pane = next;
        boolean sameApproval = approval == null ? open == null : open != null && approval.id.equals(open.id);
        approval = open;
        boolean needs = next.needsYou();
        card.style(p, p.state(next.status), needs ? 0.12f : 0.25f, needs);
        title.setText(next.title());

        head.removeViews(1, head.getChildCount() - 1);
        head.addView(UiKit.chip(host, p, PaneOrder.statusLabel(next, open != null), p.state(next.status), needs));

        sub.removeAllViews();
        if (next.agent != null) sub.addView(UiKit.chip(host, p, next.agent, p.agent(next.agent), false));
        StringBuilder line = new StringBuilder();
        if (next.name != null && !next.name.isEmpty() && !next.project().isEmpty()) line.append(next.project()).append(" \u00b7 ");
        if (next.runStart > 0 && "working".equals(next.status)) line.append("running ").append(PaneOrder.timeAgo(next.runStart, now));
        else line.append(PaneOrder.timeAgo(next.lastChange, now));
        TextView meta = UiKit.text(host, line, 13, p.muted, false);
        sub.addView(meta, UiKit.lp(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT, next.agent != null ? UiKit.dp(host, 8) : 0, 0, 0, 0));

        String said = next.lastPrompt != null && !next.lastPrompt.isEmpty() ? next.lastPrompt : next.sessionTitle != null && !next.sessionTitle.isEmpty() ? next.sessionTitle : next.lastLine();
        prompt.setText(said);
        prompt.setVisibility(said.isEmpty() ? View.GONE : View.VISIBLE);

        if (!sameApproval) showApproval();
        yesNo.setVisibility(needs && open == null ? View.VISIBLE : View.GONE);
        messageRow.setVisibility(next.agent == null ? View.GONE : View.VISIBLE);
        field.setHint(needs ? "Reply to " + next.title() : "Message " + next.title());
        send.setText(needs ? "Reply" : "Send");
        enable(!busy);
    }

    private void showApproval() {
        approvalBox.removeAllViews();
        approvalBox.setVisibility(approval == null ? View.GONE : View.VISIBLE);
        if (approval == null) return;
        approvalBox.addView(UiKit.text(host, approval.question, 15, p.text, true));
        if (!approval.detail.isEmpty()) {
            TextView detail = UiKit.text(host, approval.detail, 12, p.muted, false);
            detail.setTypeface(Typeface.MONOSPACE);
            detail.setMaxLines(8);
            detail.setEllipsize(TextUtils.TruncateAt.END);
            approvalBox.addView(detail, UiKit.wide(host, 4));
        }
        for (int i = 0; i < approval.options.size(); i++) {
            int row = i;
            String label = approval.options.get(i);
            int style = i == 0 ? UiKit.PRIMARY : ApprovalInfo.isDeny(label) ? UiKit.DANGER : UiKit.PLAIN;
            approvalBox.addView(UiKit.button(host, p, label, style, v -> choose(row)), UiKit.wide(host, 6));
        }
    }

    private void enable(boolean on) {
        for (int i = 0; i < approvalBox.getChildCount(); i++) approvalBox.getChildAt(i).setEnabled(on);
        for (int i = 0; i < yesNo.getChildCount(); i++) yesNo.getChildAt(i).setEnabled(on);
        send.setEnabled(on);
    }

    private String path(String leaf) {
        // a tmux pane id starts with %, which a URL path must escape
        return "/api/panes/" + pane.id.replace("%", "%25") + "/" + leaf;
    }

    private void choose(int row) {
        ApprovalInfo a = approval;
        post("approval", a.body(row), null);
    }

    private void answer(String yesOrNo) {
        post("answer", "{\"answer\":\"" + yesOrNo + "\"}", null);
    }

    private void message() {
        String text = field.getText().toString().trim();
        if (text.isEmpty()) return;
        boolean reply = pane.needsYou();
        post(reply ? "reply" : "send", reply ? Answers.body("reply", approval == null ? null : approval.id, text) : "{\"text\":" + Answers.quote(text) + "}", field);
    }

    /** One write at a time per card; a refusal is shown in the card in the server's words. */
    private void post(String leaf, String json, EditText clear) {
        if (busy) return;
        busy = true;
        enable(false);
        error.setVisibility(View.GONE);
        Bg.run(host, () -> NativeApi.post(host, path(leaf), json), (value, e) -> {
            busy = false;
            enable(true);
            if (e == null) {
                if (clear != null) clear.setText("");
                cb.changed();
                return;
            }
            int status = e instanceof NativeApi.Refusal ? ((NativeApi.Refusal) e).status : 0;
            error.setText(status == 409 && leaf.equals("approval") ? "That one was already answered. Showing what is on screen now." : status == 404 ? "That pane is gone." : e.getMessage());
            error.setVisibility(View.VISIBLE);
            if (status == 409 || status == 404) cb.changed();
        });
    }
}
