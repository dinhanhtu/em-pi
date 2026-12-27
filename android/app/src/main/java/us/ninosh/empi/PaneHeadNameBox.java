package us.ninosh.empi;

import android.app.Activity;
import android.text.Editable;
import android.text.InputFilter;
import android.text.TextWatcher;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;

/** The box a pane is named in (web/src/ui/PaneName.tsx): empty clears the name, Save waits until the draft differs from the name. */
final class PaneHeadNameBox {
    interface Listener {
        void save(String next);

        void cancel();

        /** The draft cannot be a name: shown where the card shows errors, the box stays open. */
        void invalid(String why);
    }

    private final LinearLayout row;
    private final EditText field;
    private final Button save;
    private String current = "";

    PaneHeadNameBox(Activity host, Palette p, Listener listener) {
        row = UiKit.row(host);
        field = UiKit.field(host, p, "No name yet", false);
        field.setSingleLine();
        field.setFilters(new InputFilter[] {new InputFilter.LengthFilter(PaneHeadName.MAX)});
        field.setContentDescription("Name for this pane");
        save = UiKit.button(host, p, "Save", UiKit.PRIMARY, v -> {
            String next = field.getText().toString().trim();
            if (next.equals(current)) {
                listener.cancel();
                return;
            }
            String why = PaneHeadName.problem(next);
            if (why != null) listener.invalid(why);
            else listener.save(next);
        });
        field.addTextChangedListener(new TextWatcher() {
            @Override
            public void beforeTextChanged(CharSequence s, int start, int count, int after) {}

            @Override
            public void onTextChanged(CharSequence s, int start, int before, int count) {}

            @Override
            public void afterTextChanged(Editable s) {
                enable();
            }
        });
        row.addView(field, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));
        row.addView(save, UiKit.lp(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT, UiKit.dp(host, 8), 0, 0, 0));
        row.addView(UiKit.button(host, p, "Cancel", UiKit.PLAIN, v -> listener.cancel()), UiKit.lp(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT, UiKit.dp(host, 8), 0, 0, 0));
    }

    LinearLayout view() {
        return row;
    }

    /** Opens on the pane's present name ("" for none). */
    void open(String name) {
        current = name;
        field.setHint(name.isEmpty() ? "No name yet" : "Empty clears the name");
        field.setText(name);
        field.setSelection(field.getText().length());
        field.requestFocus();
        enable();
    }

    /** While a save is on its way nothing else can be tapped. */
    void busy(boolean on) {
        field.setEnabled(!on);
        save.setEnabled(!on && !field.getText().toString().trim().equals(current));
        save.setAlpha(save.isEnabled() ? 1f : 0.5f);
    }

    private void enable() {
        save.setEnabled(!field.getText().toString().trim().equals(current));
        save.setAlpha(save.isEnabled() ? 1f : 0.5f);
    }
}
