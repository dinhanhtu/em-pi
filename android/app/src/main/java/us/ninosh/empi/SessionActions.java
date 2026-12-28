package us.ninosh.empi;

import android.app.Activity;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.json.JSONObject;

import java.io.IOException;
import java.util.List;
import java.util.function.Consumer;

/**
 * What a past session offers beside reading it: Resume it in a new pane, or continue it in another agent. A first tap only asks and
 * a second within a few seconds does it (web ResumeButton, HandoverBar); either opens the new pane.
 */
final class SessionActions {
    private static final long ASK_MS = 4000;

    private final Activity host;
    private final Consumer<String> openPane;
    private final Handler handler = new Handler(Looper.getMainLooper());
    /** The hand-over chips, the notice and the error: under the page header. */
    final LinearLayout view;
    private final LinearLayout chips;
    private final TextView notice;
    private final TextView error;
    /** Resume, for the page header. */
    final Button resume;
    private Palette p;
    private String id;
    private String agent = "omp";
    private String project = "";
    private int step;
    private String asked;
    private boolean busy;
    private boolean listed;
    private boolean handable;
    private String runningPane;

    SessionActions(Activity host, Palette p, Consumer<String> openPane) {
        this.host = host;
        this.p = p;
        this.openPane = openPane;
        view = UiKit.column(host);
        chips = UiKit.row(host);
        chips.setPadding(UiKit.dp(host, 12), 0, UiKit.dp(host, 12), 0);
        notice = note(p.warn);
        error = note(p.bad);
        resume = UiKit.button(host, p, SessionActionsLogic.resumeLabel(0), UiKit.PRIMARY, v -> pressResume());
        view.addView(chips);
        view.addView(notice);
        view.addView(error);
        notice.setOnClickListener(v -> openPane.accept(runningPane));
        paint();
    }

    private TextView note(int color) {
        TextView t = UiKit.text(host, "", 13, color, false);
        t.setPadding(UiKit.dp(host, 12), UiKit.dp(host, 6), UiKit.dp(host, 12), UiKit.dp(host, 6));
        return t;
    }

    /** A session was read: `handable` is whether it is a session of its own (a sub-agent can be neither resumed nor handed over). */
    void session(String sessionId, String agentName, String projectName, boolean handable) {
        if (sessionId.equals(id) && agentName.equals(agent) && handable == this.handable) return;
        reset();
        id = sessionId;
        agent = agentName;
        project = projectName;
        this.handable = handable;
        paint();
    }

    /** A different session starts clean. */
    void reset() {
        handler.removeCallbacksAndMessages(null);
        id = null;
        step = 0;
        asked = null;
        busy = false;
        listed = false;
        runningPane = null;
        error.setText("");
        paint();
    }

    void relook(Palette next) {
        p = next;
        notice.setTextColor(p.warn);
        error.setTextColor(p.bad);
        paint();
    }

    private void pressResume() {
        if (id == null || step == 2) return;
        if (step == 0) {
            step = 1;
            error.setText("");
            handler.postDelayed(() -> {
                step = 0;
                runningPane = null;
                paint();
            }, ASK_MS);
            findRunning();
            paint();
            return;
        }
        handler.removeCallbacksAndMessages(null);
        step = 2;
        error.setText("");
        post("resume", "{}");
        paint();
    }

    private void findRunning() {
        String asking = id;
        Bg.run(host, () -> PaneInfo.parse(NativeApi.get(host, "/api/panes")), (List<PaneInfo> panes, IOException e) -> {
            if (e != null || !asking.equals(id) || step != 1) return;
            PaneInfo r = SessionActionsLogic.running(panes, agent, project);
            runningPane = r == null ? null : r.id;
            paint();
        });
    }

    private void pressHandover(String to) {
        if (id == null || busy) return;
        if (!to.equals(asked)) {
            asked = to;
            error.setText("");
            handler.postDelayed(() -> {
                if (!busy) {
                    asked = null;
                    paint();
                }
            }, ASK_MS);
            paint();
            return;
        }
        busy = true;
        error.setText("");
        post("handover", "{\"to\":\"" + to + "\"}");
        paint();
    }

    private void post(String what, String body) {
        String sent = id;
        Bg.run(host, () -> new JSONObject(NativeApi.post(host, "/api/sessions/" + Uri.encode(sent) + "/" + what, body)).optString("paneId"), (pane, e) -> {
            step = 0;
            busy = false;
            asked = null;
            boolean started = e == null && pane != null && !pane.isEmpty();
            if (!started) error.setText(SessionActionsLogic.failure(e == null ? null : e.getMessage()));
            paint();
            if (started && sent.equals(id)) openPane.accept(pane);
        });
    }

    private void paint() {
        resume.setText(SessionActionsLogic.resumeLabel(step));
        resume.setEnabled(step != 2);
        error.setVisibility(error.getText().length() == 0 ? View.GONE : View.VISIBLE);
        notice.setVisibility(runningPane == null ? View.GONE : View.VISIBLE);
        notice.setText(SessionActionsLogic.runningNote(agent));
        chips.removeAllViews();
        String[] targets = handable ? SessionActionsLogic.handoverTargets(agent) : new String[0];
        chips.setVisibility(targets.length == 0 ? View.GONE : View.VISIBLE);
        boolean folded = targets.length > 1 && !listed && asked == null;
        if (folded) chips.addView(chip("Continue in \u25be", v -> fold()));
        else for (String to : targets) {
            Button b = chip(SessionActionsLogic.handoverLabel(to, asked, busy), v -> pressHandover(to));
            b.setEnabled(!busy);
            chips.addView(b);
        }
        if (!folded && targets.length > 1 && asked == null) {
            Button hide = chip("\u00d7", v -> fold());
            hide.setContentDescription("Hide the list");
            hide.setMinWidth(0);
            chips.addView(hide);
        }
    }

    private void fold() {
        listed = !listed;
        paint();
    }

    private Button chip(String label, View.OnClickListener tap) {
        Button b = UiKit.button(host, p, label, UiKit.PLAIN, tap);
        b.setLayoutParams(UiKit.lp(-2, -2, 0, 0, UiKit.dp(host, 8), 0));
        return b;
    }
}
