package us.ninosh.empi;

import android.app.Activity;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.util.ArrayList;
import java.util.List;

/**
 * The permission dialog of an omp, Claude Code, Gemini or opencode pane (ui/ApprovalPanel.tsx): what it would run and a
 * button per choice, plus the Yes / No row for a bare y/n question. It reads the dialog itself, every second while the
 * pane waits, so the card needs nothing from the list but the pane.
 */
final class ApprovalSection implements PaneSection {
    private static final long PERIOD_MS = 1000;
    private static final long RELOAD_AFTER_ANSWER_MS = 300;

    private final Activity host;
    private final Palette p;
    private final AskHost cb;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final LinearLayout root;
    private final LinearLayout panel;
    private final ApprovalYesNo yesNo;
    private final TextView error;
    private final AskPoller poller;
    private final List<Button> choices = new ArrayList<>();
    private final Runnable endGrace = this::graceOver;
    private PaneInfo pane;
    private ApprovalInfo approval;
    /** The dialog just tapped: hidden at once while the agent redraws, shown again only if it is still there after the grace. */
    private String answered;
    private String built;
    private boolean paneGone;
    private boolean busy;
    private int sendingRow = -1;

    ApprovalSection(Activity host, Palette p, AskHost cb) {
        this.host = host;
        this.p = p;
        this.cb = cb;
        root = UiKit.column(host);
        panel = UiKit.column(host);
        int pad = UiKit.dp(host, 10);
        panel.setPadding(pad, pad, pad, pad);
        panel.setBackground(UiKit.shape(host, p.wash(p.bad, 0.12f), p.bad, 1, 12));
        root.addView(panel, UiKit.wide(host, 0));
        error = UiKit.text(host, "", 13, p.bad, false);
        yesNo = new ApprovalYesNo(host, p, cb, this::say);
        root.addView(yesNo.view(), UiKit.wide(host, 0));
        root.addView(error, UiKit.wide(host, 6));
        poller = new AskPoller(root, PERIOD_MS, this::read);
        render();
    }

    @Override
    public View view() {
        return root;
    }

    /** The card left the list: stop reading the dialog. */
    void release() {
        poller.stop();
        handler.removeCallbacks(endGrace);
    }

    /** The id of the dialog the card shows, for a typed reply to name it; null when none is open. */
    String openId() {
        return isOpen() ? approval.id : null;
    }

    boolean isOpen() {
        return approval != null && !approval.id.equals(answered);
    }

    @Override
    public void update(PaneInfo next, long now) {
        pane = next;
        boolean wanted = next.needsYou() && next.canApprove();
        if (!wanted) {
            paneGone = false;
            say(null);
            if (approval != null || answered != null) {
                approval = null;
                answered = null;
                handler.removeCallbacks(endGrace);
                cb.shownChanged();
            }
        }
        poller.refreshed(wanted && !paneGone);
        render();
    }

    private void read(Runnable done) {
        String id = pane.id;
        Bg.run(host, () -> ApprovalInfo.parse(NativeApi.get(host, AskErrors.path(id, "approval"))), (a, e) -> {
            if (e == null) {
                show(a);
            } else if (AskErrors.paneGone(AskErrors.status(e))) {
                // only the 404 ends the asking; a blip or a restart keeps the last good read and tries again
                paneGone = true;
                show(null);
            }
            done.run();
        });
    }

    private void show(ApprovalInfo next) {
        boolean was = isOpen();
        // a message about the last dialog (already answered, say) stays until the next one shows
        if (next != null && (approval == null || !next.id.equals(approval.id))) say(null);
        approval = next;
        render();
        if (was != isOpen()) cb.shownChanged();
    }

    private void graceOver() {
        answered = null;
        render();
        cb.shownChanged();
    }

    private void render() {
        boolean open = isOpen();
        panel.setVisibility(open ? View.VISIBLE : View.GONE);
        if (!open) {
            built = null;
            choices.clear();
        } else if (!approval.id.equals(built)) {
            build();
        }
        for (int i = 0; i < choices.size(); i++) {
            choices.get(i).setEnabled(!busy);
            choices.get(i).setText(i == sendingRow ? "Sending\u2026" : approval.options.get(i));
        }
        if (pane != null) yesNo.update(pane, approval == null && answered == null);
        root.setVisibility(open || yesNo.shown() || error.getVisibility() == View.VISIBLE ? View.VISIBLE : View.GONE);
    }

    private void build() {
        panel.removeAllViews();
        choices.clear();
        built = approval.id;
        panel.addView(UiKit.text(host, approval.question, 15, p.text, true));
        if (!approval.detail.isEmpty()) panel.addView(ApprovalDetailView.create(host, p, approval), UiKit.wide(host, 6));
        for (int i = 0; i < approval.options.size(); i++) {
            int row = i;
            String label = approval.options.get(i);
            int style = i == 0 ? UiKit.PRIMARY : ApprovalInfo.isDeny(label) ? UiKit.DANGER : UiKit.PLAIN;
            Button b = UiKit.button(host, p, label, style, v -> choose(row));
            b.setGravity(Gravity.START | Gravity.CENTER_VERTICAL);
            choices.add(b);
            panel.addView(b, UiKit.wide(host, 6));
        }
    }

    private void choose(int row) {
        ApprovalInfo a = approval;
        if (busy || a == null) return;
        busy = true;
        sendingRow = row;
        say(null);
        render();
        Bg.run(host, () -> NativeApi.post(host, AskErrors.path(pane.id, "approval"), a.body(row)), (v, e) -> {
            busy = false;
            sendingRow = -1;
            if (e == null) {
                answered = a.id;
                handler.removeCallbacks(endGrace);
                handler.postDelayed(endGrace, ApprovalInfo.ANSWER_GRACE_MS);
                poller.reload(RELOAD_AFTER_ANSWER_MS);
                render();
                cb.shownChanged();
                cb.changed();
                return;
            }
            int status = AskErrors.status(e);
            // a tap on a dialog already answered elsewhere: read again at once so the card shows what is there now
            if (AskErrors.questionMoved(status)) poller.reload(0);
            say(AskErrors.questionMoved(status) ? ApprovalInfo.ALREADY_ANSWERED : AskErrors.words(e));
            if (AskErrors.paneGone(status)) cb.changed();
        });
    }

    /** A line under the dialog, or none when `message` is null. */
    private void say(String message) {
        error.setText(message == null ? "" : message);
        error.setVisibility(message == null ? View.GONE : View.VISIBLE);
        if (pane != null) render();
    }
}
