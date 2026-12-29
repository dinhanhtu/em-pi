package us.ninosh.empi;

import android.app.Activity;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;

/** The talk about the plan: say what to change and the model answers and may revise it. Kept between draws, so the text being typed survives them. */
final class MonitorTalk {
    final LinearLayout view;
    private final EditText message;
    private final Button send;

    MonitorTalk(Activity host, Palette p, Runnable onSend) {
        view = UiKit.column(host);
        view.addView(UiKit.text(host, "Talk about the plan", 14, p.text, true));
        message = UiKit.field(host, p, "e.g. run the API tasks first, then the web tasks in parallel", true);
        message.setMinLines(2);
        message.setContentDescription("What to change in the plan");
        view.addView(message, UiKit.wide(host, 6));
        view.addView(ComposeCheckView.under(host, p, message), UiKit.wide(host, 0));
        send = UiKit.button(host, p, "Send", UiKit.PRIMARY, v -> onSend.run());
        view.addView(send, UiKit.wide(host, 6));
    }

    String text() {
        return message.getText().toString().trim();
    }

    void clear() {
        message.setText("");
    }

    /** While the model is answering, a second message would be refused. */
    void busy(boolean on) {
        send.setEnabled(!on);
        send.setText(on ? "Thinking\u2026" : "Send");
    }
}
