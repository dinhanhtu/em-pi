package us.ninosh.empi;

import android.app.Activity;
import android.text.Editable;
import android.text.TextWatcher;
import android.view.View;
import android.view.inputmethod.EditorInfo;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;

import java.util.List;

/** The command box with its key row, and the line that answers a running command; what was typed survives the screen being drawn again. */
final class ConsoleBox {
    interface Host {
        void run(String command);

        void send(String line);

        void interrupt();

        /** The commands run here, newest first, each once. */
        List<String> history();
    }

    final LinearLayout view;
    private final EditText input;
    private final EditText answer;
    private final View answerRow;
    private final View answerCheck;
    private final Button go;
    private final Host host;
    private String draft = "";
    private String answerDraft = "";
    private int past = -1;
    private boolean setting;

    /** `before` is the box this one replaces, if any: its drafts carry over. */
    ConsoleBox(Activity activity, Palette p, Host host, ConsoleBox before) {
        this.host = host;
        if (before != null) {
            draft = before.draft;
            answerDraft = before.answerDraft;
        }
        view = UiKit.column(activity);
        input = UiKit.field(activity, p, "Command to run in this folder", false);
        input.setText(draft);
        input.setSelection(draft.length());
        input.setImeOptions(EditorInfo.IME_ACTION_GO);
        input.setOnEditorActionListener((v, action, e) -> {
            host.run(command());
            return true;
        });
        input.addTextChangedListener(watch(s -> {
            draft = s;
            if (!setting) past = -1;
        }));
        go = UiKit.button(activity, p, "Run", UiKit.PRIMARY, v -> host.run(command()));
        LinearLayout line = UiKit.row(activity);
        line.addView(input, new LinearLayout.LayoutParams(0, -2, 1f));
        line.addView(go, UiKit.lp(-2, -2, UiKit.dp(activity, 8), 0, 0, 0));
        view.addView(line, UiKit.wide(activity, 0));
        view.addView(ConsoleKeys.row(activity, p, input, () -> older(1), () -> older(-1)), UiKit.wide(activity, 4));
        answer = UiKit.field(activity, p, "Answer the newest running command", false);
        answer.setText(answerDraft);
        answer.addTextChangedListener(watch(s -> answerDraft = s));
        LinearLayout reply = UiKit.row(activity);
        reply.addView(answer, new LinearLayout.LayoutParams(0, -2, 1f));
        reply.addView(UiKit.button(activity, p, "Send", UiKit.PLAIN, v -> {
            host.send(answer.getText().toString());
            answer.setText("");
        }), UiKit.lp(-2, -2, UiKit.dp(activity, 8), 0, 0, 0));
        reply.addView(UiKit.button(activity, p, "^C", UiKit.DANGER, v -> host.interrupt()), UiKit.lp(-2, -2, UiKit.dp(activity, 8), 0, 0, 0));
        answerRow = reply;
        answerRow.setVisibility(View.GONE);
        view.addView(reply, UiKit.wide(activity, 6));
        // only the answer box is prose; the command box holds a shell command
        answerCheck = ComposeCheckView.under(activity, p, answer);
        answerCheck.setVisibility(View.GONE);
        view.addView(answerCheck);
    }

    String command() {
        return input.getText().toString();
    }

    void put(String text) {
        setting = true;
        input.setText(text);
        input.setSelection(text.length());
        setting = false;
    }

    void edit(String text) {
        put(text);
        past = -1;
        input.requestFocus();
    }

    void sent() {
        put("");
        past = -1;
    }

    void busy(boolean on) {
        go.setEnabled(!on);
    }

    void answering(boolean on) {
        answerRow.setVisibility(on ? View.VISIBLE : View.GONE);
        answerCheck.setVisibility(on ? View.VISIBLE : View.GONE);
    }

    private void older(int by) {
        List<String> h = host.history();
        past = ConsoleLogic.step(past, by, h.size());
        put(past < 0 ? "" : h.get(past));
    }

    private interface Text {
        void got(String s);
    }

    private static TextWatcher watch(Text t) {
        return new TextWatcher() {
            @Override
            public void beforeTextChanged(CharSequence s, int a, int b, int c) {}

            @Override
            public void onTextChanged(CharSequence s, int a, int b, int c) {}

            @Override
            public void afterTextChanged(Editable e) {
                t.got(e.toString());
            }
        };
    }
}
