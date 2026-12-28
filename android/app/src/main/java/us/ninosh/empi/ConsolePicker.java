package us.ninosh.empi;

import android.app.Activity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.AdapterView;
import android.widget.ArrayAdapter;
import android.widget.Spinner;
import android.widget.TextView;

import java.util.List;
import java.util.function.Consumer;

/** The project folder to run commands in, as a spinner in the app's colours. */
final class ConsolePicker {
    private ConsolePicker() {}

    static Spinner build(Activity host, Palette p, List<String> names, String project, Consumer<String> picked) {
        Spinner pick = new Spinner(host);
        pick.setContentDescription("Project folder");
        pick.setBackground(UiKit.shape(host, p.surface, p.border, 1, 12));
        if (names == null || names.isEmpty()) return pick;
        ArrayAdapter<String> adapter = new ArrayAdapter<String>(host, android.R.layout.simple_spinner_item, names) {
            @Override
            public View getView(int at, View v, ViewGroup parent) {
                TextView t = (TextView) super.getView(at, v, parent);
                t.setTextColor(p.text);
                return t;
            }

            @Override
            public View getDropDownView(int at, View v, ViewGroup parent) {
                TextView t = (TextView) super.getDropDownView(at, v, parent);
                t.setTextColor(p.text);
                t.setBackgroundColor(p.surface);
                return t;
            }
        };
        adapter.setDropDownViewResource(android.R.layout.simple_spinner_dropdown_item);
        pick.setAdapter(adapter);
        // chosen before the listener exists, so setting it up is not a pick
        pick.setSelection(Math.max(0, names.indexOf(project)), false);
        pick.setOnItemSelectedListener(new AdapterView.OnItemSelectedListener() {
            @Override
            public void onItemSelected(AdapterView<?> parent, View v, int at, long id) {
                picked.accept(names.get(at));
            }

            @Override
            public void onNothingSelected(AdapterView<?> parent) {}
        });
        return pick;
    }
}
