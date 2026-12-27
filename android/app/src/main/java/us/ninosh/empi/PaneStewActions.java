package us.ninosh.empi;

import android.app.Activity;
import android.view.View;
import android.widget.LinearLayout;

import org.json.JSONObject;

import java.util.function.BooleanSupplier;

/** What the open steward offers to do to the pane, in the web's order: its model, account and context, the report switches, its name and the Session menu. */
final class PaneStewActions {
    private final LinearLayout root;
    private final PaneStewModel model;
    private final PaneStewAccountActions account;
    private final PaneStewSwitches switches;
    private final PaneStewName name;
    private final PaneStewAgentControls agent;

    /** `reload` asks for the account again. */
    PaneStewActions(Activity host, Palette p, PaneInfo pane, PaneStewSteward.Hooks hooks, Runnable reload, BooleanSupplier speaks) {
        root = UiKit.column(host);
        model = new PaneStewModel(host, p, pane.id, reload);
        account = new PaneStewAccountActions(host, p, pane.id, reload);
        switches = new PaneStewSwitches(host, p, speaks);
        name = new PaneStewName(host, p, pane.id, hooks);
        agent = new PaneStewAgentControls(host, p, pane.id, pane.agent, hooks);
        root.addView(model.view(), UiKit.wide(host, 8));
        root.addView(account.view(), UiKit.wide(host, 0));
        boolean agentic = pane.agent != null && !pane.agent.isEmpty();
        if (agentic) root.addView(switches.view(), UiKit.wide(host, 8));
        root.addView(name.view(), UiKit.wide(host, 8));
        if (agentic) root.addView(agent.view(), UiKit.wide(host, 8));
    }

    View view() {
        return root;
    }

    void update(PaneInfo pane, JSONObject accountData) {
        name.update(pane.name);
        model.update(accountData);
        account.update(accountData);
        switches.refresh();
    }

    void release() {
        model.release();
        account.release();
        agent.release();
    }
}
