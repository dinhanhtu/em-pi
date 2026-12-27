package us.ninosh.empi;

import android.app.Activity;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.json.JSONObject;

/** Naming the pane from the steward's details (web/src/ui/PaneName.tsx): a button that opens the name box. Suggestions from other panes' names are not offered. */
final class PaneStewName implements PaneHeadNameBox.Listener {
    private final Activity host;
    private final String paneId;
    private final PaneStewSteward.Hooks hooks;
    private final LinearLayout root;
    private final Button button;
    private final PaneHeadNameBox box;
    private final TextView error;
    private String name = "";

    PaneStewName(Activity host, Palette p, String paneId, PaneStewSteward.Hooks hooks) {
        this.host = host;
        this.paneId = paneId;
        this.hooks = hooks;
        root = UiKit.column(host);
        button = UiKit.button(host, p, "Name", UiKit.PLAIN, v -> open());
        box = new PaneHeadNameBox(host, p, this);
        box.view().setVisibility(View.GONE);
        error = PaneStewUi.note(host, p, "", true);
        error.setVisibility(View.GONE);
        PaneStewUi.addWrap(host, root, button, 0);
        root.addView(box.view(), UiKit.wide(host, 4));
        root.addView(error);
    }

    View view() {
        return root;
    }

    /** The pane's name now; an open box keeps what is being typed. */
    void update(String now) {
        name = now == null ? "" : now;
        button.setText(name.isEmpty() ? "Name" : "Rename");
    }

    private void open() {
        error.setVisibility(View.GONE);
        box.open(name);
        box.view().setVisibility(View.VISIBLE);
        button.setVisibility(View.GONE);
    }

    private void close() {
        box.view().setVisibility(View.GONE);
        button.setVisibility(View.VISIBLE);
    }

    @Override
    public void save(String next) {
        box.busy(true);
        String body = "{\"name\":" + JSONObject.quote(next) + "}";
        Bg.run(host, () -> NativeApi.post(host, PaneHeadHttp.path(paneId, "name"), body), (v, e) -> {
            box.busy(false);
            if (e != null) {
                invalid(e.getMessage());
                return;
            }
            close();
            hooks.renamed();
        });
    }

    @Override
    public void cancel() {
        close();
    }

    @Override
    public void invalid(String why) {
        error.setText(why);
        error.setVisibility(View.VISIBLE);
    }
}
