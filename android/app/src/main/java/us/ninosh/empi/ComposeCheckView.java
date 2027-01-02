package us.ninosh.empi;

import android.app.Activity;
import android.text.Editable;
import android.text.TextWatcher;
import android.view.KeyEvent;
import android.view.View;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.util.ArrayList;
import java.util.List;
import java.util.function.Predicate;
import java.util.function.Supplier;

/**
 * The message box's grammar check (the web WordingButton's Check, Ctrl-G on the text client): {@link #run} sends the draft to
 * `/api/wording/check` and lists what it finds under the box; a tap on a row puts that fix in the draft. A row goes once its words
 * are no longer in the draft.
 */
final class ComposeCheckView {
    private final Activity host;
    private final Palette p;
    private final Supplier<String> draft;
    private final Predicate<String> put;
    private final Button button;
    private final LinearLayout list;
    private final TextView note;
    private List<ComposeCheck.Issue> issues = new ArrayList<>();
    private boolean busy;
    /** Bumped by every check and every {@link #reset}: an answer for an older draft is dropped. */
    private int round;

    /** `draft` reads the box; `put` writes a fixed draft back into it and says whether the box took it (a length limit may not). */
    ComposeCheckView(Activity host, Palette p, Supplier<String> draft, Predicate<String> put) {
        this.host = host;
        this.p = p;
        this.draft = draft;
        this.put = put;
        button = UiKit.button(host, p, "Check", UiKit.PLAIN, v -> run());
        button.setContentDescription("Check the grammar of this message (Ctrl-G)");
        list = UiKit.column(host);
        note = UiKit.text(host, "", 13, p.muted, false);
        list.addView(note);
        list.setVisibility(View.GONE);
    }

    /**
     * The check for a plain text box (the console's answer box, the steward's question): a Check button with its rows, to put
     * under the box, and Ctrl-G in the box does the same as the button.
     */
    static View under(Activity host, Palette p, EditText box) {
        ComposeCheckView check = on(host, p, box);
        LinearLayout under = UiKit.column(host);
        under.addView(UiKit.bar(host, check.button()), UiKit.wide(host, 4));
        under.addView(check.list(), UiKit.wide(host, 4));
        return under;
    }

    /** The check wired to a plain text box: Ctrl-G in the box runs it, and a change of the text drops the rows it made stale. */
    static ComposeCheckView on(Activity host, Palette p, EditText box) {
        ComposeCheckView check = new ComposeCheckView(host, p, () -> box.getText().toString(), text -> fill(box, text));
        box.setOnKeyListener((v, keyCode, event) -> {
            if (keyCode != KeyEvent.KEYCODE_G || !event.isCtrlPressed()) return false;
            if (event.getAction() == KeyEvent.ACTION_DOWN) check.run();
            return true;
        });
        box.addTextChangedListener(new TextWatcher() {
            @Override public void beforeTextChanged(CharSequence s, int a, int b, int c) {}

            @Override public void onTextChanged(CharSequence s, int a, int b, int c) {}

            @Override
            public void afterTextChanged(Editable s) {
                check.typed(s.toString());
            }
        });
        return check;
    }

    /**
     * A fix from the check: the box now holds `text`, caret after it. False when a length limit cut it (the draft is then put
     * back); a box that is switched off is left alone.
     */
    static boolean fill(EditText box, String text) {
        if (!box.isEnabled()) return true;
        String before = box.getText().toString();
        box.setText(text);
        if (!box.getText().toString().equals(text)) {
            box.setText(before);
            box.setSelection(before.length());
            return false;
        }
        box.setSelection(text.length());
        box.requestFocus();
        return true;
    }

    View button() {
        return button;
    }

    View list() {
        return list;
    }

    /** Checks the draft; with nothing typed, or a check already running, nothing happens. */
    void run() {
        String text = draft.get();
        if (busy || text.trim().isEmpty()) return;
        busy = true;
        int mine = ++round;
        button.setEnabled(false);
        show("Checking\u2026");
        Bg.run(host, () -> ComposeCheck.parse(NativeApi.post(host, "/api/wording/check", ComposeCheck.body(text))), (found, e) -> {
            busy = false;
            button.setEnabled(true);
            if (mine != round) return;
            if (found == null) {
                show(ComposeSend.error(e));
                return;
            }
            issues = ComposeCheck.stillThere(found, draft.get());
            if (issues.isEmpty()) show("Wording found nothing to fix.");
            else rows();
        });
    }

    /** The draft changed: rows whose words went are dropped, and the list closes when none are left. */
    void typed(String text) {
        if (issues.isEmpty()) return;
        List<ComposeCheck.Issue> left = ComposeCheck.stillThere(issues, text);
        if (left.size() == issues.size()) return;
        issues = left;
        if (issues.isEmpty()) hide();
        else rows();
    }

    /** The box moved to another pane or was cleared: what was found is about other words. */
    void reset() {
        round++;
        issues = new ArrayList<>();
        hide();
    }

    private void fix(ComposeCheck.Issue i) {
        String next = ComposeCheck.apply(draft.get(), i);
        if (next == null) return;
        // the box reports the change back through typed(), which drops this row
        say(put.test(next) ? "" : "That fix would make the text too long: shorten it first.");
    }

    private void say(String words) {
        note.setText(words);
        note.setVisibility(words.isEmpty() ? View.GONE : View.VISIBLE);
    }

    private void show(String words) {
        list.removeAllViews();
        say(words);
        list.addView(note);
        list.setVisibility(View.VISIBLE);
    }

    private void hide() {
        list.removeAllViews();
        say("");
        list.addView(note);
        list.setVisibility(View.GONE);
    }

    private void rows() {
        list.removeAllViews();
        say("");
        list.addView(note);
        for (ComposeCheck.Issue i : issues) {
            Button row = UiKit.button(host, p, ComposeCheck.label(i), UiKit.PLAIN, v -> fix(i));
            row.setGravity(android.view.Gravity.START | android.view.Gravity.CENTER_VERTICAL);
            row.setContentDescription(i.reason.isEmpty() ? ComposeCheck.label(i) : ComposeCheck.label(i) + ". " + i.reason);
            list.addView(row, UiKit.wide(host, 4));
            if (!i.reason.isEmpty()) list.addView(UiKit.text(host, i.reason, 12, p.muted, false));
        }
        list.setVisibility(View.VISIBLE);
    }
}
