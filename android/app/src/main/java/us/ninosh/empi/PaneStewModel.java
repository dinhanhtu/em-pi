package us.ninosh.empi;

import android.app.Activity;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.json.JSONObject;

/**
 * The pane's model, shut as one button naming it; a tap opens the box (web/src/ui/PaneModel.tsx). The change is typed into the
 * pane as `/model <name>`, and a busy agent is waited out because the server only types into an idle one.
 */
final class PaneStewModel {
    private final Activity host;
    private final String paneId;
    private final Runnable changed;
    private final LinearLayout root;
    private final Button shut;
    private final LinearLayout form;
    private final BulkModelField field;
    private final Button change;
    private final TextView error;
    private final PaneStewIdle idle;
    private String model = "";

    PaneStewModel(Activity host, Palette p, String paneId, Runnable changed) {
        this.host = host;
        this.paneId = paneId;
        this.changed = changed;
        idle = new PaneStewIdle(host);
        root = UiKit.column(host);
        shut = UiKit.button(host, p, "Change model", UiKit.PLAIN, v -> open());
        PaneStewUi.addWrap(host, root, shut, 0);
        form = UiKit.column(host);
        form.setVisibility(View.GONE);
        field = new BulkModelField(host, p, "Model for this pane", "its model now", this::refresh);
        form.addView(field.view);
        form.addView(UiKit.text(host, "Typed as /model <name>: omp takes a listed name, claude takes sonnet, opus or haiku.", 13, p.muted, false), UiKit.wide(host, 4));
        change = UiKit.button(host, p, "Change model", UiKit.PRIMARY, v -> change());
        LinearLayout actions = UiKit.row(host);
        actions.addView(change, UiKit.lp(-2, -2, 0, 0, UiKit.dp(host, 8), 0));
        actions.addView(UiKit.button(host, p, "Cancel", UiKit.PLAIN, v -> {
            idle.cancel();
            close();
        }));
        form.addView(actions, UiKit.wide(host, 8));
        error = PaneStewUi.note(host, p, "", true);
        error.setVisibility(View.GONE);
        form.addView(error);
        root.addView(form, UiKit.wide(host, 4));
    }

    View view() {
        return root;
    }

    /** The model the agent runs now, from the account read; omp and claude are the agents that take /model. */
    void update(JSONObject account) {
        JSONObject ctx = account == null ? null : account.optJSONObject("context");
        model = ctx == null ? "" : ctx.optString("model", "");
        String agent = account == null ? "" : account.optString("agent");
        root.setVisibility("omp".equals(agent) || "claude".equals(agent) ? View.VISIBLE : View.GONE);
        shut.setText(model.isEmpty() ? "Change model" : "Model: " + PaneHeadFormat.shortModel(model));
    }

    void release() {
        idle.release();
    }

    private void open() {
        field.set(model);
        error.setVisibility(View.GONE);
        shut.setVisibility(View.GONE);
        form.setVisibility(View.VISIBLE);
        refresh();
    }

    private void close() {
        form.setVisibility(View.GONE);
        shut.setVisibility(View.VISIBLE);
    }

    private void refresh() {
        boolean posting = idle.running() && !idle.waiting();
        change.setText(idle.waiting() ? "Waiting for the agent\u2026 tap to cancel" : posting ? "Changing\u2026" : "Change model");
        change.setEnabled(idle.waiting() || (!posting && !field.value().trim().isEmpty()));
        change.setAlpha(change.isEnabled() ? 1f : 0.5f);
        field.enable(!idle.running());
    }

    private void change() {
        if (idle.waiting()) {
            idle.cancel();
            return;
        }
        error.setVisibility(View.GONE);
        String body = "{\"model\":" + JSONObject.quote(field.value().trim()) + "}";
        idle.start(() -> NativeApi.post(host, PaneHeadHttp.path(paneId, "model"), body), this::refresh, (end, e) -> {
            if (PaneStewIdle.DONE.equals(end)) {
                close();
                changed.run();
            } else if (PaneStewIdle.GAVE_UP.equals(end)) {
                fail("The agent stayed busy for 10 minutes: tap Change model again when it is idle.");
            } else if (e != null) {
                fail(e.getMessage());
            }
            refresh();
        });
        refresh();
    }

    private void fail(String why) {
        error.setText(why);
        error.setVisibility(View.VISIBLE);
    }
}
