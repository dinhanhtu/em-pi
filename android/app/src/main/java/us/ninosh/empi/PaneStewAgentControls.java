package us.ninosh.empi;

import android.app.Activity;
import android.view.View;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.json.JSONException;
import org.json.JSONObject;

/**
 * The Session menu (web/src/ui/AgentControls.tsx): replace the pane's agent with a new or the last session, restart it, or close
 * it. Each ends the running agent, so each asks first. A Rex pane can only be closed.
 */
final class PaneStewAgentControls {
    private static final String[][] ACTIONS = {{"new", "New session"}, {"resume", "Resume last"}, {"restart", "Restart"}, {"close", "Close"}};

    private final Activity host;
    private final String paneId;
    private final String agent;
    private final PaneStewSteward.Hooks hooks;
    private final LinearLayout root;
    private Palette p;
    private boolean open;
    private boolean busy;
    private String failure = "";

    PaneStewAgentControls(Activity host, Palette p, String paneId, String agent, PaneStewSteward.Hooks hooks) {
        this.host = host;
        this.p = p;
        this.paneId = paneId;
        this.agent = agent;
        this.hooks = hooks;
        root = UiKit.column(host);
        draw();
    }

    View view() {
        return root;
    }

    void relook(Palette next) {
        p = next;
        draw();
    }

    /** Nothing is waited for after this: the pane page is closing. */
    void release() {
        root.removeAllViews();
    }

    private void draw() {
        root.removeAllViews();
        PaneStewUi.addWrap(host, root, UiKit.button(host, p, open ? "Session \u25b4" : "Session \u25be", UiKit.PLAIN, v -> {
            open = !open;
            draw();
        }), 0);
        if (open) {
            PaneHeadFlow grid = new PaneHeadFlow(host, 8);
            boolean closeOnly = PaneStewLogic.rexPane(paneId);
            for (String[] a : ACTIONS) {
                if (closeOnly && !a[0].equals("close")) continue;
                View b = UiKit.button(host, p, a[1], a[0].equals("close") ? UiKit.DANGER : UiKit.PLAIN, v -> ask(a[0]));
                b.setEnabled(!busy);
                b.setAlpha(busy ? 0.5f : 1f);
                grid.addView(b);
            }
            root.addView(grid, UiKit.wide(host, 8));
        }
        if (!failure.isEmpty()) {
            TextView t = PaneStewUi.note(host, p, failure, true);
            t.setContentDescription("Error: " + failure);
            root.addView(t);
        }
    }

    private void ask(String action) {
        if (busy) return;
        AskConfirm.show(host, p, PaneStewLogic.agentAsk(action, agent), "Yes", yes -> {
            if (yes) act(action);
        });
    }

    private void act(String action) {
        busy = true;
        failure = "";
        draw();
        Bg.run(host, () -> closed(NativeApi.post(host, PaneHeadHttp.path(paneId, action), "{}")), (gone, e) -> {
            busy = false;
            if (e != null) failure = e.getMessage();
            else open = false;
            draw();
            if (e == null) hooks.agentActed(gone);
        });
    }

    /** Whether the server ended the pane itself; a plain acknowledgement says no. */
    private static boolean closed(String body) {
        try {
            return new JSONObject(body).optBoolean("paneClosed", false);
        } catch (JSONException notJson) {
            return false;
        }
    }
}
