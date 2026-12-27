package us.ninosh.empi;

import android.app.Activity;
import android.graphics.Typeface;
import android.text.Editable;
import android.text.InputType;
import android.text.TextWatcher;
import android.util.TypedValue;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputMethodManager;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;

/** The search bar above the terminal text: a field, the "i/n" count and the previous, next and close buttons (the web's FindBar). */
final class PaneTermFindBar {
    interface Listener {
        void onQuery(String query);

        void onStep(int by);

        void onClose();
    }

    private final Activity host;
    private final Listener listener;
    private final LinearLayout root;
    private Palette p;
    private EditText field;
    private TextView label;
    private Button prev;
    private Button next;
    private String query = "";
    private int count;
    private int index;

    PaneTermFindBar(Activity host, Palette p, Listener listener) {
        this.host = host;
        this.p = p;
        this.listener = listener;
        root = UiKit.column(host);
        build();
    }

    View view() {
        return root;
    }

    String query() {
        return query;
    }

    /** `index` is the 0-based match showing. */
    void count(int count, int index) {
        this.count = count;
        this.index = index;
        paintCount();
    }

    void focus() {
        field.requestFocus();
        InputMethodManager imm = (InputMethodManager) host.getSystemService(Activity.INPUT_METHOD_SERVICE);
        imm.showSoftInput(field, 0);
    }

    void blur() {
        InputMethodManager imm = (InputMethodManager) host.getSystemService(Activity.INPUT_METHOD_SERVICE);
        imm.hideSoftInputFromWindow(field.getWindowToken(), 0);
    }

    void relook(Palette np) {
        p = np;
        build();
    }

    private void build() {
        root.removeAllViews();
        root.setBackground(UiKit.shape(host, p.surface, p.surface, 0, 0));
        int pad = UiKit.dp(host, 8);
        root.setPadding(pad, UiKit.dp(host, 6), pad, 0);

        field = UiKit.field(host, p, "Find in screen", false);
        field.setContentDescription("Find in the terminal screen");
        field.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS);
        field.setSingleLine(true);
        field.setTypeface(Typeface.MONOSPACE);
        field.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15);
        field.setImeOptions(EditorInfo.IME_ACTION_NEXT);
        field.setText(query);
        field.setOnEditorActionListener((v, action, e) -> {
            if (e != null && e.getAction() != KeyEvent.ACTION_DOWN) return true;
            listener.onStep(e != null && e.isShiftPressed() ? -1 : 1);
            return true;
        });
        field.setOnKeyListener((v, code, e) -> {
            if (code != KeyEvent.KEYCODE_ESCAPE) return false;
            if (e.getAction() == KeyEvent.ACTION_UP) listener.onClose();
            return true;
        });
        field.addTextChangedListener(new TextWatcher() {
            @Override public void beforeTextChanged(CharSequence s, int a, int b, int c) {}

            @Override public void onTextChanged(CharSequence s, int a, int b, int c) {}

            @Override public void afterTextChanged(Editable s) {
                query = s.toString();
                listener.onQuery(query);
            }
        });
        root.addView(field, UiKit.lp(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT, 0, 0, 0, 0));

        LinearLayout row = UiKit.row(host);
        label = UiKit.text(host, "", 13, p.muted, false);
        label.setContentDescription("Match count");
        label.setPadding(UiKit.dp(host, 4), 0, 0, 0);
        label.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
        row.addView(label, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        prev = step("\u25b2", "Previous match", -1);
        next = step("\u25bc", "Next match", 1);
        row.addView(prev, buttonParams());
        row.addView(next, buttonParams());
        Button close = UiKit.button(host, p, "\u00d7", UiKit.PLAIN, v -> listener.onClose());
        close.setContentDescription("Close search");
        squeeze(close);
        row.addView(close, buttonParams());
        root.addView(row, UiKit.lp(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT, 0, UiKit.dp(host, 4), 0, UiKit.dp(host, 6)));

        View rule = new View(host);
        rule.setBackgroundColor(p.border);
        root.addView(rule, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, Math.max(1, UiKit.dp(host, 1))));
        paintCount();
    }

    private Button step(String glyph, String description, int by) {
        Button b = UiKit.button(host, p, glyph, UiKit.PLAIN, v -> listener.onStep(by));
        b.setContentDescription(description);
        squeeze(b);
        return b;
    }

    private void squeeze(Button b) {
        b.setMinWidth(UiKit.dp(host, 44));
        b.setPadding(0, 0, 0, 0);
    }

    private LinearLayout.LayoutParams buttonParams() {
        return UiKit.lp(UiKit.dp(host, 44), UiKit.dp(host, 44), UiKit.dp(host, 6), 0, 0, 0);
    }

    private void paintCount() {
        label.setText(query.isEmpty() ? "" : (count > 0 ? index + 1 : 0) + "/" + count);
        for (Button b : new Button[] {prev, next}) {
            b.setEnabled(count > 0);
            b.setAlpha(count > 0 ? 1f : 0.4f);
        }
    }
}
