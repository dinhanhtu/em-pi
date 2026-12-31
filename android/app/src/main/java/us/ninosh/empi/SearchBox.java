package us.ninosh.empi;

import android.app.Activity;
import android.text.Editable;
import android.text.TextWatcher;
import android.view.View;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputMethodManager;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.util.ArrayList;
import java.util.List;
import java.util.function.Consumer;
import java.util.function.Supplier;

/**
 * A filter-as-you-type search box that completes the query (the web's SearchField): first from earlier queries that found
 * something, then from `names` the screen already holds. Grey text follows the caret and a line under the field offers the
 * whole suggestion to tap. The filtering stays the caller's: it gets the text on every change and reports how many items match.
 */
final class SearchBox {
    private final Activity host;
    private final Palette p;
    private final SearchRecent recent;
    private final Supplier<List<String>> names;
    private final ComposeField field;
    private final LinearLayout root;
    private final Runnable keep = this::keep;
    private Runnable submit;
    private int count;

    /** `text` is what the box starts with; `onText` hears the changes after that, not this. */
    SearchBox(Activity host, Palette p, String hint, String store, String text, Supplier<List<String>> names, Consumer<String> onText) {
        this.host = host;
        this.p = p;
        recent = new SearchRecent(host, store);
        this.names = names;
        root = UiKit.column(host);
        field = new ComposeField(host, p, hint);
        field.caseBlind();
        field.setContentDescription(hint);
        field.setSingleLine(true);
        field.setImeOptions(EditorInfo.IME_ACTION_SEARCH);
        field.setText(text);
        field.setOnEditorActionListener((v, action, e) -> {
            if (submit != null) {
                submit.run();
                return true;
            }
            if (SearchRecent.worth(text(), count)) keep();
            return false;
        });
        field.addTextChangedListener(new TextWatcher() {
            @Override public void beforeTextChanged(CharSequence s, int a, int b, int c) {}

            @Override public void onTextChanged(CharSequence s, int a, int b, int c) {}

            @Override
            public void afterTextChanged(Editable s) {
                field.removeCallbacks(keep);
                suggest();
                onText.accept(s.toString());
            }
        });
        root.addView(field, UiKit.lp(-1, -2, 0, 0, 0, 0));
        TextView hit = UiKit.text(host, "", 13, p.accentText, false);
        hit.setVisibility(View.GONE);
        hit.setOnClickListener(v -> field.accept());
        Runnable paint = () -> {
            String h = field.hit();
            hit.setText(h == null ? "" : "\u21e5 " + h);
            hit.setVisibility(h == null ? View.GONE : View.VISIBLE);
        };
        field.onHit(paint);
        root.addView(hit, UiKit.lp(-2, -2, UiKit.dp(host, 4), UiKit.dp(host, 2), 0, 0));
        suggest();
    }

    /** Adds the grammar check (a Check button, Ctrl-G) under the box, for a search that takes words, not names. */
    SearchBox checked() {
        root.addView(ComposeCheckView.under(host, p, field), UiKit.wide(host, 0));
        return this;
    }

    /** The search key runs `run` instead of leaving the box to filter as it is typed: for a search that asks the server and so waits for a press. */
    SearchBox submitting(Runnable run) {
        submit = run;
        return this;
    }

    /** The field with its suggestion line: show, hide and place this. */
    View view() {
        return root;
    }

    String text() {
        return field.getText().toString();
    }

    void setText(String text) {
        field.setText(text);
    }

    void focus() {
        field.requestFocus();
    }

    void blur() {
        InputMethodManager imm = (InputMethodManager) field.getContext().getSystemService(Activity.INPUT_METHOD_SERVICE);
        if (imm != null) imm.hideSoftInputFromWindow(field.getWindowToken(), 0);
    }

    /** How many items the query matches now: a query is only worth keeping once it found something, and left alone a moment. */
    void count(int matching) {
        count = matching;
        field.removeCallbacks(keep);
        if (SearchRecent.worth(text(), count)) field.postDelayed(keep, SearchRecent.IDLE_MS);
    }

    private void keep() {
        recent.remember(text().trim());
        suggest();
    }

    private void suggest() {
        List<String> from = new ArrayList<>(recent.list());
        if (names != null) from.addAll(names.get());
        field.recent(from);
    }
}
