package us.ninosh.empi;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

/**
 * The actions row of a pane card (web PaneList.tsx): shut it is one button naming what is inside; a tap lists Pin, Name,
 * Expand/Collapse, the shared session's link and stop, and Close or Remove, and using one shuts the list again.
 */
final class PaneHeadActions implements PaneSection {
    private static final String GONE = "Pane no longer exists.";

    private final Activity host;
    private final Palette p;
    private final PaneHeadReply reply;
    private final Runnable changed;
    private final LinearLayout root;
    private final TextView error;
    private final Button summary;
    private final PaneHeadFlow flow;
    private final Button pin;
    private final Button name;
    private final Button collapse;
    private final Button open;
    private final Button stop;
    private final Button close;
    private final PaneHeadNameBox nameBox;
    private PaneInfo pane;
    private boolean expanded;
    private boolean naming;

    /** `reply` supplies the collapse state of the card's reply; `changed` is PaneCard.Callbacks.changed (re-read the list). */
    PaneHeadActions(Activity host, Palette p, PaneHeadReply reply, Runnable changed) {
        this.host = host;
        this.p = p;
        this.reply = reply;
        this.changed = changed;
        root = UiKit.column(host);
        error = UiKit.text(host, "", 14, p.bad, false);
        error.setVisibility(View.GONE);
        summary = UiKit.button(host, p, "", UiKit.PLAIN, v -> setExpanded(true));
        flow = new PaneHeadFlow(host, 8);
        pin = UiKit.button(host, p, "", UiKit.PLAIN, v -> { setExpanded(false); post("pin", "{\"pinned\":" + !pinned() + "}", false); });
        pin.setCompoundDrawablePadding(UiKit.dp(host, 6));
        pin.setCompoundDrawables(new PaneHeadPinIcon(p.text, UiKit.dp(host, 18)), null, null, null);
        name = UiKit.button(host, p, "", UiKit.PLAIN, v -> startNaming());
        collapse = UiKit.button(host, p, "", UiKit.PLAIN, v -> { setExpanded(false); reply.toggle(); });
        open = UiKit.button(host, p, "Open shared session", UiKit.PLAIN, v -> openShared());
        stop = UiKit.button(host, p, "Stop sharing", UiKit.DANGER, v -> { setExpanded(false); post("collab-stop", null, false); });
        close = UiKit.button(host, p, "", UiKit.DANGER, v -> askClose());
        for (Button b : new Button[] {pin, name, collapse, open, stop, close}) flow.addView(b);
        flow.addView(UiKit.button(host, p, "\u00d7", UiKit.PLAIN, v -> setExpanded(false)));
        nameBox = new PaneHeadNameBox(host, p, new PaneHeadNameBox.Listener() {
            @Override
            public void save(String next) {
                nameBox.busy(true);
                post("name", "{\"name\":" + JSONObject.quote(next) + "}", false);
            }
            @Override
            public void cancel() {
                setExpanded(false);
            }
            @Override
            public void invalid(String why) {
                showError(why);
            }
        });
        root.addView(error);
        // one compact dark-glass pill under the card, not a full-width button
        summary.setBackground(UiKit.shape(host, p.surface, p.border, 1, 999));
        summary.setPadding(UiKit.dp(host, 16), 0, UiKit.dp(host, 16), 0);
        root.addView(summary, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT));
        root.addView(flow, UiKit.wide(host, 0));
        root.addView(nameBox.view(), UiKit.wide(host, 0));
        setExpanded(false);
    }

    @Override
    public View view() {
        return root;
    }

    @Override
    public void update(PaneInfo pane, long now) {
        this.pane = pane;
        boolean named = pane.name != null && !pane.name.isEmpty();
        boolean pinned = pinned();
        boolean shared = shared();
        boolean canCollapse = reply.collapsible();
        boolean collapsed = reply.collapsed();
        summary.setText(summaryLabel(pinned, named, shared, canCollapse, collapsed, pane.agent != null) + " \u25be");
        pin.setText(pinned ? "Unpin" : "Pin to top");
        name.setText(named ? "Rename" : "Name");
        collapse.setText(collapsed ? "Expand" : "Collapse");
        collapse.setVisibility(canCollapse ? View.VISIBLE : View.GONE);
        open.setVisibility(shared ? View.VISIBLE : View.GONE);
        stop.setVisibility(shared ? View.VISIBLE : View.GONE);
        close.setText(pane.agent != null ? "Close" : "Remove");
    }

    /** What the shut button says: "Pin · Name · Sharing · Collapse · Close". */
    static String summaryLabel(boolean pinned, boolean named, boolean shared, boolean canCollapse, boolean collapsed, boolean agent) {
        List<String> parts = new ArrayList<>();
        parts.add(pinned ? "Pinned" : "Pin");
        parts.add(named ? "Rename" : "Name");
        if (shared) parts.add("Sharing");
        if (canCollapse) parts.add(collapsed ? "Expand" : "Collapse");
        parts.add(agent ? "Close" : "Remove");
        return String.join(" \u00b7 ", parts);
    }

    private boolean pinned() {
        return pane != null && pane.pinnedAt >= 0;
    }

    /** Sharing is started from the terminal; the card only offers to open or stop one that is running. */
    private boolean shared() {
        return pane != null && pane.raw.optBoolean("isOmp") && !collabLink().isEmpty();
    }

    private String collabLink() {
        return pane == null || pane.raw.isNull("collabLink") ? "" : pane.raw.optString("collabLink", "");
    }

    private void setExpanded(boolean on) {
        expanded = on;
        naming = false;
        nameBox.busy(false);
        layout();
    }

    private void startNaming() {
        naming = true;
        nameBox.open(pane != null && pane.name != null ? pane.name : "");
        layout();
    }

    private void layout() {
        summary.setVisibility(!expanded && !naming ? View.VISIBLE : View.GONE);
        flow.setVisibility(expanded && !naming ? View.VISIBLE : View.GONE);
        nameBox.view().setVisibility(naming ? View.VISIBLE : View.GONE);
    }

    private void showError(String message) {
        error.setText(message);
        error.setVisibility(message.isEmpty() ? View.GONE : View.VISIBLE);
    }

    private void askClose() {
        boolean agent = pane.agent != null;
        String what = agent ? "Close " + pane.agent + "? It is stopped." : "Remove " + (pane.name != null && !pane.name.isEmpty() ? pane.name : pane.target) + "? Whatever runs in it is stopped.";
        new AlertDialog.Builder(host)
                .setMessage(what)
                .setPositiveButton(agent ? "Close" : "Remove", (d, w) -> {
                    setExpanded(false);
                    post(agent ? "close" : "remove", "{}", !agent);
                })
                .setNegativeButton("Cancel", null)
                .show();
    }

    private void openShared() {
        setExpanded(false);
        String link = collabLink();
        if (!link.startsWith("https://") && !link.startsWith("http://")) return;
        try {
            host.startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(link)));
        } catch (ActivityNotFoundException e) {
            showError("No app can open the shared session.");
        }
    }

    /** A pane already gone is what Remove was after: the list is read again instead of an error left on a dead card. */
    private void post(String leaf, String json, boolean goneIsDone) {
        showError("");
        String path = PaneHeadHttp.path(pane.id, leaf);
        Bg.run(host, () -> NativeApi.post(host, path, json), (v, e) -> {
            nameBox.busy(false);
            if (e == null || goneIsDone && GONE.equals(e.getMessage())) {
                setExpanded(false);
                changed.run();
            } else {
                showError(e.getMessage());
            }
        });
    }
}
