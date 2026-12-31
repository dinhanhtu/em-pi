package us.ninosh.empi;

import android.app.Activity;
import android.net.Uri;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.json.JSONObject;

import java.util.List;

/** "Send to pane" under an open question: forwards its title and body to a live agent, for the answer that lives in a conversation (web ui/GateSend.tsx). */
final class GateSend {
    private final Activity host;
    private final Palette p;
    private final LinearLayout box;
    private final Button toggle;
    private final TextView status;
    private final LinearLayout choices;
    private boolean open;
    private boolean sending;
    private String shown = "";

    GateSend(Activity host, Palette p) {
        this.host = host;
        this.p = p;
        box = UiKit.column(host);
        LinearLayout head = UiKit.row(host);
        toggle = UiKit.button(host, p, "Send to pane", UiKit.PLAIN, null);
        head.addView(toggle);
        status = UiKit.text(host, "", 12, p.muted, false);
        status.setPadding(UiKit.dp(host, 10), 0, 0, 0);
        head.addView(status);
        box.addView(head);
        choices = UiKit.column(host);
        box.addView(choices, UiKit.wide(host, 6));
        fold(false);
        toggle.setOnClickListener(v -> {
            status.setText("");
            fold(!open);
        });
    }

    private void fold(boolean on) {
        open = on;
        toggle.setText(on ? "Cancel" : "Send to pane");
        choices.setVisibility(on ? View.VISIBLE : View.GONE);
    }

    View view() {
        return box;
    }

    /** The choices are rebuilt only when the offered panes change, so a refresh does not swap a button under a finger. */
    void update(GateInfo g, List<PaneInfo> panes) {
        box.setVisibility(g.open() ? View.VISIBLE : View.GONE);
        List<PaneInfo> ranked = GateSendLogic.rank(panes, g);
        StringBuilder key = new StringBuilder();
        for (PaneInfo pane : ranked) key.append(pane.id).append('\n').append(pane.title()).append('\n');
        if (key.toString().equals(shown)) return;
        shown = key.toString();
        choices.removeAllViews();
        if (ranked.isEmpty()) choices.addView(UiKit.text(host, "No agent panes running.", 12, p.muted, false));
        String text = GateSendLogic.text(g);
        for (PaneInfo pane : ranked) {
            Button b = UiKit.button(host, p, "@" + pane.title(), UiKit.PLAIN, null);
            b.setOnClickListener(v -> send(pane, text));
            choices.addView(b, UiKit.wide(host, 4));
        }
    }

    private void send(PaneInfo pane, String text) {
        if (sending) return;
        sending = true;
        status.setTextColor(p.muted);
        status.setText("Sending\u2026");
        Bg.run(host, () -> NativeApi.post(host, "/api/panes/" + Uri.encode(pane.id) + "/reply", new JSONObject().put("text", text).toString()), (v, e) -> {
            sending = false;
            status.setTextColor(e == null ? p.muted : p.bad);
            status.setText(e == null ? "Sent to @" + pane.title() + "." : ComposeSend.error(e));
            if (e == null) fold(false);
        });
    }
}
