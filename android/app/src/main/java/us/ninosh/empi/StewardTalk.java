package us.ninosh.empi;

import android.app.Activity;
import android.text.Editable;
import android.text.TextWatcher;
import android.view.inputmethod.EditorInfo;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;

import java.util.function.Consumer;

/**
 * The part of the steward that is opened on purpose (web/src/ui/StewardTalk.tsx): a report now, a question typed or spoken
 * (Ask, or Route to see where a message belongs), attachments, and the folded settings.
 */
final class StewardTalk {
    final LinearLayout view;
    final StewardSettings settings;
    private final Consumer<String> ask;
    private final EditText question;
    private final Button report;
    private final Button submit;
    private final StewardAttach attach;
    private final StewardMic mic;
    private final StewardRoute route;
    private final StewardAtProjects at;
    private final StewardWording wording;
    private boolean working;
    private boolean settingsOpen;

    StewardTalk(Activity host, Palette p, StewardHost app, StewardVoice voice, Consumer<String> ask, Runnable reportNow) {
        this.ask = ask;
        view = UiKit.column(host);
        settings = new StewardSettings(host, p, voice);
        report = UiKit.button(host, p, "Report now", UiKit.PRIMARY, v -> reportNow.run());
        Button gear = UiKit.button(host, p, "Settings", UiKit.PLAIN, v -> {
            settingsOpen = !settingsOpen;
            settings.show(settingsOpen);
        });
        LinearLayout actions = UiKit.row(host);
        actions.addView(report, UiKit.lp(-2, -2, 0, 0, UiKit.dp(host, 8), 0));
        actions.addView(gear);
        view.addView(actions, UiKit.wide(host, 0));

        question = UiKit.field(host, p, "Ask or tell the steward", false);
        question.setContentDescription("Ask the steward");
        question.setImeOptions(EditorInfo.IME_ACTION_SEND);
        question.setSingleLine(true);
        submit = UiKit.button(host, p, "Ask", UiKit.PLAIN, v -> submit());
        LinearLayout box = UiKit.row(host);
        box.addView(question, UiKit.lp(0, -2, 0, 0, UiKit.dp(host, 8), 0));
        ((LinearLayout.LayoutParams) question.getLayoutParams()).weight = 1;
        box.addView(submit);
        view.addView(box, UiKit.wide(host, 8));
        ComposeCheckView check = ComposeCheckView.on(host, p, question);
        wording = new StewardWording(host, p, question, check);
        view.addView(UiKit.bar(host, check.button(), wording.button), UiKit.wide(host, 4));
        view.addView(wording.error, UiKit.wide(host, 4));
        view.addView(check.list(), UiKit.wide(host, 4));

        at = new StewardAtProjects(host, p, next -> {
            question.setText(next);
            question.setSelection(next.length());
        });
        attach = new StewardAttach(host, p, app::pickFile, this::refresh);
        mic = new StewardMic(host, p, app::askMicrophone, said -> {
            String old = question.getText().toString();
            question.setText(old.trim().isEmpty() ? said : old.replaceAll("\\s+$", "") + " " + said);
            question.setSelection(question.length());
        });
        route = new StewardRoute(host, p, () -> question.getText().toString(), app::openPane);
        LinearLayout tools = UiKit.row(host);
        tools.addView(mic.view);
        if (app.canPickFile()) tools.addView(attach.button);
        tools.addView(route.button);
        view.addView(tools, UiKit.wide(host, 4));
        view.addView(mic.error, UiKit.wide(host, 4));
        view.addView(route.panel, UiKit.wide(host, 0));
        view.addView(at.view, UiKit.wide(host, 6));
        view.addView(attach.strip, UiKit.wide(host, 6));
        view.addView(settings.view, UiKit.wide(host, 8));

        question.setOnEditorActionListener((v, action, event) -> {
            if (action != EditorInfo.IME_ACTION_SEND) return false;
            submit();
            return true;
        });
        question.addTextChangedListener(new TextWatcher() {
            @Override
            public void beforeTextChanged(CharSequence s, int a, int b, int c) {}

            @Override
            public void onTextChanged(CharSequence s, int a, int b, int c) {}

            @Override
            public void afterTextChanged(Editable s) {
                refresh();
                at.update(s.toString());
            }
        });
        refresh();
    }

    /** While a report is being written the box, mic, route and attach wait, as in the web. */
    void working(boolean now) {
        working = now;
        report.setText(now ? "Writing\u2026" : "Report now");
        refresh();
    }

    /** Frees the microphone when the desk is left. */
    void release() {
        mic.release();
    }

    private void refresh() {
        String q = question.getText().toString().trim();
        submit.setEnabled(!working && !attach.uploading() && (!q.isEmpty() || attach.any()));
        report.setEnabled(!working);
        mic.disable(working);
        wording.disable(working);
        attach.disable(working);
        route.refresh(working || attach.uploading());
    }

    private void submit() {
        String q = question.getText().toString().trim();
        if ((q.isEmpty() && !attach.any()) || working || attach.uploading()) return;
        String joined = attach.join(q);
        question.setText("");
        attach.clear();
        ask.accept(joined);
    }
}
