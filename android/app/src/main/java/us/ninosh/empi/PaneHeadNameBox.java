package us.ninosh.empi;

import android.app.Activity;
import android.text.Editable;
import android.text.InputFilter;
import android.text.TextWatcher;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.util.ArrayList;
import java.util.List;

/**
 * The box a pane is named in (web/src/ui/PaneName.tsx): empty clears the name, Save waits until the draft differs from the name.
 * What is typed completes to a name another pane carries, as grey text after the caret and a line to tap under the box.
 */
final class PaneHeadNameBox {
    interface Listener {
        void save(String next);

        void cancel();

        /** The draft cannot be a name: shown where the card shows errors, the box stays open. */
        void invalid(String why);
    }

    private final Activity host;
    private final LinearLayout column;
    private final ComposeField field;
    private final Button save;
    private final TextView hit;
    private String current = "";
    private int asked;

    PaneHeadNameBox(Activity host, Palette p, Listener listener) {
        this.host = host;
        LinearLayout row = UiKit.row(host);
        column = UiKit.column(host);
        field = new ComposeField(host, p, "No name yet");
        field.caseBlind();
        field.setSingleLine();
        hit = UiKit.text(host, "", 13, p.accentText, false);
        hit.setVisibility(View.GONE);
        hit.setOnClickListener(v -> field.accept());
        field.onHit(() -> {
            String h = field.hit();
            hit.setText(h == null ? "" : "\u21e5 " + h);
            hit.setVisibility(h == null ? View.GONE : View.VISIBLE);
        });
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
        column.addView(row);
        column.addView(hit);
    }

    LinearLayout view() {
        return column;
    }

    /** Opens on the pane's present name ("" for none); the other panes' names are read while the box is open. */
    void open(String name) {
        current = name;
        int mine = ++asked;
        field.recent(new ArrayList<>());
        Bg.run(host, () -> PaneInfo.parse(NativeApi.get(host, "/api/panes")), (panes, err) -> {
            // a box opened again meanwhile asks for itself; a host that does not answer just leaves the box without suggestions
            if (err != null || panes == null || mine != asked) return;
            List<String> names = new ArrayList<>();
            for (PaneInfo q : panes) if (q.name != null && !q.name.isEmpty() && !q.name.equals(current) && !names.contains(q.name)) names.add(q.name);
            field.recent(names);
        });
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
