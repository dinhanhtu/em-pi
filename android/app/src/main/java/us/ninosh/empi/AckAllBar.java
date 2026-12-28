package us.ninosh.empi;

import android.app.Activity;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.io.IOException;
import java.util.ArrayList;
import java.util.List;

/** One button for several open questions that only need an OK (web AckAll.tsx). */
final class AckAllBar {
    interface Sender {
        void send(String gateId) throws IOException;
    }

    /** Answers one at a time and stops at the first refusal, so what is left stays on screen with its reason; null when all went through. */
    static String each(List<String> ids, Sender sender) {
        for (String id : ids) {
            try {
                sender.send(id);
            } catch (IOException e) {
                return e.getMessage() == null ? "" : e.getMessage();
            }
        }
        return null;
    }

    private final Activity host;
    private final Runnable changed;
    private final LinearLayout box;
    private final Button button;
    private final TextView error;
    private List<String> ids = new ArrayList<>();
    private boolean busy;

    AckAllBar(Activity host, Palette p, Runnable changed) {
        this.host = host;
        this.changed = changed;
        box = UiKit.column(host);
        box.setVisibility(View.GONE);
        button = UiKit.button(host, p, "", UiKit.PRIMARY, v -> run());
        box.addView(button, UiKit.wide(host, 0));
        error = UiKit.text(host, "", 13, p.bad, false);
        error.setVisibility(View.GONE);
        box.addView(error, UiKit.wide(host, 4));
    }

    View view() {
        return box;
    }

    /** The open questions of the list shown that only ask for an OK. */
    void update(List<GateInfo> shown) {
        ids = new ArrayList<>();
        for (GateInfo g : shown) if (g.open() && g.ack()) ids.add(g.id);
        // the refusal stays after the list shrinks below two, or it would vanish with the button
        button.setVisibility(ids.size() >= 2 ? View.VISIBLE : View.GONE);
        button.setText(busy ? "Sending\u2026" : "OK all " + ids.size());
        button.setEnabled(!busy);
        box.setVisibility(ids.size() >= 2 || error.getVisibility() == View.VISIBLE ? View.VISIBLE : View.GONE);
    }

    private void run() {
        if (busy) return;
        busy = true;
        error.setVisibility(View.GONE);
        List<String> now = ids;
        button.setText("Sending\u2026");
        button.setEnabled(false);
        Bg.run(host, () -> each(now, id -> NativeApi.post(host, Answers.gatePath(id), "{\"selected\":[\"ok\"]}")), (failed, e) -> {
            busy = false;
            if (failed != null) {
                error.setText(GateInfo.refusal(failed));
                error.setVisibility(View.VISIBLE);
            }
            changed.run();
        });
    }
}
