package us.ninosh.empi;

import android.app.Activity;
import android.os.SystemClock;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;

import java.util.function.Consumer;

/** The Yes / No row for an agent that ended its screen on a bare y/n question (the card's /answer route). */
final class ApprovalYesNo {
    private final Activity host;
    private final AskHost cb;
    private final Consumer<String> say;
    private final LinearLayout row;
    private final Button yes;
    private final Button no;
    private String paneId = "";
    private boolean busy;
    private long hiddenUntil;

    /** `say` shows a message under the card, or clears it when given null. */
    ApprovalYesNo(Activity host, Palette p, AskHost cb, Consumer<String> say) {
        this.host = host;
        this.cb = cb;
        this.say = say;
        row = UiKit.row(host);
        yes = UiKit.button(host, p, "Yes", UiKit.PRIMARY, v -> send("yes"));
        no = UiKit.button(host, p, "No", UiKit.DANGER, v -> send("no"));
        row.addView(yes, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));
        LinearLayout.LayoutParams gap = UiKit.lp(0, LinearLayout.LayoutParams.WRAP_CONTENT, UiKit.dp(host, 8), 0, 0, 0);
        gap.weight = 1f;
        row.addView(no, gap);
    }

    View view() {
        return row;
    }

    /** `allowed` is false while a dialog or an answer to one is on screen: then the question is not a bare y/n. */
    void update(PaneInfo pane, boolean allowed) {
        paneId = pane.id;
        boolean show = allowed && pane.needsYou() && SystemClock.uptimeMillis() >= hiddenUntil && ApprovalInfo.wantsYesNo(pane.preview);
        row.setVisibility(show ? View.VISIBLE : View.GONE);
        yes.setEnabled(!busy);
        no.setEnabled(!busy);
    }

    boolean shown() {
        return row.getVisibility() == View.VISIBLE;
    }

    private void send(String answer) {
        if (busy) return;
        busy = true;
        say.accept(null);
        yes.setEnabled(false);
        no.setEnabled(false);
        Bg.run(host, () -> NativeApi.post(host, AskErrors.path(paneId, "answer"), "{\"answer\":\"" + answer + "\"}"), (v, e) -> {
            busy = false;
            yes.setEnabled(true);
            no.setEnabled(true);
            if (e == null) {
                // the question stays on screen until the agent redraws; a second tap would send another key
                hiddenUntil = SystemClock.uptimeMillis() + ApprovalInfo.ANSWER_GRACE_MS;
                row.setVisibility(View.GONE);
                cb.changed();
                return;
            }
            int status = AskErrors.status(e);
            say.accept(AskErrors.words(e));
            if (AskErrors.questionMoved(status) || AskErrors.paneGone(status)) cb.changed();
        });
    }
}
