package us.ninosh.empi;

import android.app.Activity;
import android.view.Gravity;
import android.view.View;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputMethodManager;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

/**
 * The whole-session search box: the field, Go and close, and under it the earlier query the typed text continues, to tap
 * (the web's SearchField with storeKey "search-recent:transcript").
 */
final class PaneTxSearchBar {
    private final Activity host;
    private final SearchRecent recent;
    private final ComposeField field;
    private final LinearLayout root;

    PaneTxSearchBar(Activity host, Palette p, String text, Runnable submit, Runnable close) {
        this.host = host;
        recent = new SearchRecent(host, SearchRecent.TRANSCRIPT);
        root = UiKit.column(host);
        LinearLayout bar = UiKit.row(host);
        bar.setGravity(Gravity.CENTER_VERTICAL);
        bar.setPadding(UiKit.dp(host, 12), UiKit.dp(host, 8), UiKit.dp(host, 8), UiKit.dp(host, 4));
        field = new ComposeField(host, p, "Search the whole session");
        field.caseBlind();
        field.recent(recent.list());
        field.setContentDescription("Search the whole session");
        field.setSingleLine(true);
        field.setImeOptions(EditorInfo.IME_ACTION_SEARCH);
        field.setText(text);
        field.setOnEditorActionListener((v, action, e) -> {
            submit.run();
            return true;
        });
        bar.addView(field, new LinearLayout.LayoutParams(0, -2, 1));
        bar.addView(UiKit.button(host, p, "Go", UiKit.PRIMARY, v -> submit.run()), UiKit.lp(-2, -2, UiKit.dp(host, 8), 0, 0, 0));
        Button x = UiKit.button(host, p, "\u2715", UiKit.PLAIN, v -> close.run());
        x.setContentDescription("Close search");
        bar.addView(x, UiKit.lp(-2, -2, UiKit.dp(host, 4), 0, 0, 0));
        root.addView(bar);
        TextView hit = UiKit.text(host, "", 13, p.accentText, false);
        hit.setVisibility(View.GONE);
        hit.setOnClickListener(v -> field.accept());
        Runnable paint = () -> {
            String h = field.hit();
            hit.setText(h == null ? "" : "\u21e5 " + h);
            hit.setVisibility(h == null ? View.GONE : View.VISIBLE);
        };
        field.onHit(paint);
        // A rebuilt bar (palette change) already holds text whose suggestion was found before this line existed.
        paint.run();
        root.addView(hit, UiKit.lp(-2, -2, UiKit.dp(host, 16), 0, 0, UiKit.dp(host, 4)));
    }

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
        InputMethodManager imm = (InputMethodManager) host.getSystemService(Activity.INPUT_METHOD_SERVICE);
        if (imm != null) imm.hideSoftInputFromWindow(field.getWindowToken(), 0);
    }

    /** A search that found something joins the past ones. */
    void remember(String query) {
        recent.remember(query);
        field.recent(recent.list());
    }
}
