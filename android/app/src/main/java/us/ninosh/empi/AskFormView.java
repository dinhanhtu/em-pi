package us.ninosh.empi;

import android.app.Activity;
import android.content.res.ColorStateList;
import android.text.Editable;
import android.text.InputFilter;
import android.text.InputType;
import android.text.TextWatcher;
import android.view.View;
import android.view.inputmethod.EditorInfo;
import android.widget.Button;
import android.widget.CheckBox;
import android.widget.CompoundButton;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.RadioButton;
import android.widget.TextView;

import java.util.ArrayList;
import java.util.List;

/** An omp form or a Claude Code / agy choice menu as tappable options and text boxes (AskForm in ui/AskPanel.tsx). */
final class AskFormView {
    interface Send {
        void send(String body);
    }

    static final String NEEDS_TYPING = "This one needs typing, so it cannot be answered by tapping. "
            + "Answer it with Keys (Up/Down, Space, Enter) and the message box, or in the terminal.";
    private static final int TEXT_BOX_MAX = 1000;
    private static final int OTHER_MAX = 300;

    private final Activity host;
    private final Palette p;
    private final AskInfo ask;
    private final AskDraft draft;
    private final Send send;
    private final LinearLayout root;
    private final List<List<LinearLayout>> rows = new ArrayList<>();
    private final List<List<CompoundButton>> marks = new ArrayList<>();
    private final List<EditText> boxes = new ArrayList<>();
    private final List<TextView> problems = new ArrayList<>();
    private final Button submit;
    private final TextView error;
    private boolean busy;
    private boolean syncing;

    AskFormView(Activity host, Palette p, AskInfo ask, Send send) {
        this.host = host;
        this.p = p;
        this.ask = ask;
        this.send = send;
        draft = new AskDraft(ask);
        root = UiKit.column(host);
        for (int fi = 0; fi < ask.fields.size(); fi++) addField(fi, ask.fields.get(fi));
        error = UiKit.text(host, "", 13, p.bad, false);
        error.setVisibility(View.GONE);
        root.addView(error, UiKit.wide(host, 8));
        submit = UiKit.button(host, p, "Send answer", UiKit.PRIMARY, v -> trySend());
        root.addView(submit, UiKit.wide(host, 10));
        refresh();
    }

    View view() {
        return root;
    }

    void setBusy(boolean on) {
        busy = on;
        refresh();
    }

    void setError(String message) {
        error.setText(message == null ? "" : message);
        error.setVisibility(message == null ? View.GONE : View.VISIBLE);
    }

    /** Every option of every question as plain lines, for a form only the terminal can answer. */
    static View readOnly(Activity host, Palette p, AskInfo ask) {
        LinearLayout box = UiKit.column(host);
        for (AskInfo.Field f : ask.fields) {
            box.addView(UiKit.text(host, f.question, 15, p.text, true), UiKit.wide(host, 8));
            for (AskInfo.Option o : f.options) {
                box.addView(UiKit.text(host, "\u2022 " + o.label + (o.description == null ? "" : " \u2014 " + o.description), 13, p.muted, false), UiKit.wide(host, 2));
            }
        }
        box.addView(UiKit.text(host, NEEDS_TYPING, 13, p.muted, false), UiKit.wide(host, 10));
        return box;
    }

    private void addField(int fi, AskInfo.Field f) {
        root.addView(UiKit.text(host, f.question, 15, p.text, true), UiKit.wide(host, fi == 0 ? 0 : 12));
        List<LinearLayout> fieldRows = new ArrayList<>();
        List<CompoundButton> fieldMarks = new ArrayList<>();
        rows.add(fieldRows);
        marks.add(fieldMarks);
        if (f.text != null && f.hint != null) root.addView(UiKit.text(host, f.hint, 13, p.muted, false), UiKit.wide(host, 4));
        for (int oi = 0; oi < f.options.size(); oi++) {
            AskInfo.Option o = f.options.get(oi);
            LinearLayout row = UiKit.row(host);
            int pad = UiKit.dp(host, 10);
            row.setPadding(pad, pad, pad, pad);
            CompoundButton mark = f.multi ? new CheckBox(host) : new RadioButton(host);
            // the row takes the tap, so the draft stays the only place a pick lives
            mark.setClickable(false);
            mark.setButtonTintList(ColorStateList.valueOf(p.accentText));
            row.addView(mark);
            LinearLayout words = UiKit.column(host);
            words.addView(UiKit.text(host, o.label, 14, p.text, false));
            if (o.description != null) words.addView(UiKit.text(host, o.description, 12, p.muted, false));
            row.addView(words, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));
            if (o.disabled) {
                row.setAlpha(0.5f);
            } else {
                int option = oi;
                UsageTouch.named(row, "Choose an answer option");
                row.setOnClickListener(v -> {
                    draft.choose(fi, option);
                    refresh();
                });
            }
            fieldRows.add(row);
            fieldMarks.add(mark);
            root.addView(row, UiKit.wide(host, 6));
        }
        if (f.text != null) {
            addBox(fi, f.text.placeholder, f.text.maxLength > 0 ? f.text.maxLength : TEXT_BOX_MAX, 4);
        } else if (f.other) {
            root.addView(UiKit.text(host, "Other", 12, p.muted, false), UiKit.wide(host, 8));
            addBox(fi, "Type your own answer", OTHER_MAX, 2);
        } else {
            boxes.add(null);
            problems.add(null);
        }
    }

    private void addBox(int fi, String hint, int max, float top) {
        GhostBox ghost = new GhostBox(host, p, hint == null ? "" : hint, false).checked();
        EditText e = ghost.field();
        e.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS);
        e.setFilters(new InputFilter[] {new InputFilter.LengthFilter(max)});
        e.setText(draft.typed(fi));
        if (ask.fields.size() == 1) {
            // Enter sends a lone text box, as on the web
            e.setImeOptions(EditorInfo.IME_ACTION_SEND);
            e.setOnEditorActionListener((v, action, event) -> {
                if (action != EditorInfo.IME_ACTION_SEND) return false;
                trySend();
                return true;
            });
        }
        e.addTextChangedListener(new TextWatcher() {
            @Override public void beforeTextChanged(CharSequence s, int a, int b, int c) {}
            @Override public void onTextChanged(CharSequence s, int a, int b, int c) {}

            @Override
            public void afterTextChanged(Editable s) {
                if (syncing) return;
                draft.type(fi, s.toString());
                refresh();
            }
        });
        root.addView(ghost.view(), UiKit.wide(host, top));
        TextView problem = UiKit.text(host, "", 12, p.bad, false);
        problem.setVisibility(View.GONE);
        root.addView(problem, UiKit.wide(host, 2));
        boxes.add(e);
        problems.add(problem);
    }

    private void trySend() {
        if (busy || !draft.ready()) return;
        send.send(draft.body());
    }

    private void refresh() {
        for (int fi = 0; fi < rows.size(); fi++) {
            for (int oi = 0; oi < rows.get(fi).size(); oi++) {
                boolean on = draft.picked(fi, oi);
                marks.get(fi).get(oi).setChecked(on);
                rows.get(fi).get(oi).setBackground(UiKit.shape(host, on ? p.wash(p.accentText, 0.10f) : p.surface, on ? p.accentText : p.border, 1, 10));
            }
            EditText box = boxes.get(fi);
            if (box == null) continue;
            if (!box.getText().toString().equals(draft.typed(fi))) {
                // choosing a radio option empties the box
                syncing = true;
                box.setText(draft.typed(fi));
                syncing = false;
            }
            String why = draft.problem(fi);
            problems.get(fi).setText(why == null ? "" : why);
            problems.get(fi).setVisibility(why == null ? View.GONE : View.VISIBLE);
        }
        submit.setEnabled(draft.ready() && !busy);
        submit.setText(busy ? "Sending\u2026" : "Send answer");
    }
}
