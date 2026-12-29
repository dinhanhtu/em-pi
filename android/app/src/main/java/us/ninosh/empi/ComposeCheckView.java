package us.ninosh.empi;

import android.app.Activity;
import android.view.View;
import android.widget.Button;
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
