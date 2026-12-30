package us.ninosh.empi;

import android.app.Activity;
import android.app.AlertDialog;
import android.text.InputFilter;
import android.view.ViewGroup;
import android.widget.EditText;
import android.widget.LinearLayout;

import java.util.function.Consumer;

/** The box that names a run of the Console (web ConsoleParts LabelBar); an empty name takes the old one away. */
final class ConsoleLabel {
    private ConsoleLabel() {}

    static void ask(Activity host, Palette p, String current, Consumer<String> save) {
        EditText field = new EditText(host);
        field.setSingleLine(true);
        field.setHint("Name for this run");
        field.setTextColor(p.text);
        field.setHintTextColor(p.muted);
        field.setFilters(new InputFilter[] {new InputFilter.LengthFilter(ConsoleLogic.MAX_LABEL)});
        field.setText(current);
        field.setSelection(field.getText().length());
        LinearLayout box = UiKit.column(host);
        int pad = UiKit.dp(host, 16);
        box.setPadding(pad, pad / 2, pad, 0);
        box.addView(field, new ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        AlertDialog.Builder b = new AlertDialog.Builder(host).setTitle(current.isEmpty() ? "Label this run" : "Rename this run").setView(box)
            .setPositiveButton("Save", (d, w) -> save.accept(field.getText().toString().trim())).setNegativeButton("Cancel", null);
        if (!current.isEmpty()) b.setNeutralButton("Remove name", (d, w) -> save.accept(""));
        b.show();
    }
}
