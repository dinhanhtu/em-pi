package us.ninosh.empi;

import android.app.Activity;
import android.net.Uri;
import android.view.View;
import android.widget.AdapterView;
import android.widget.ArrayAdapter;
import android.widget.LinearLayout;
import android.widget.Spinner;
import android.widget.TextView;

import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

/** The "Options" fold of a routine card: one picker per choice the file declares. A step reads the value when it starts, so a pick applies to the next step. */
final class RoutineOptionsFold {
    private RoutineOptionsFold() {}

    static void add(Activity host, Palette p, LinearLayout b, RoutineCards.Card c, Runnable changed) {
        if (c.options.isEmpty() || c.gone) return;
        String key = "em-pi.inbox." + c.name + ".options";
        boolean open = PaneListPrefs.flag(host, key, false);
        b.addView(UiKit.button(host, p, RoutineOptions.summary(c.options) + (open ? " \u25b4" : " \u25be"), UiKit.PLAIN, v -> {
            PaneListPrefs.setFlag(host, key, !open);
            changed.run();
        }), UiKit.wide(host, 6));
        if (!open) return;
        TextView error = UiKit.text(host, "", 13, p.bad, false);
        error.setVisibility(View.GONE);
        for (RoutineOptions.Option o : c.options) {
            b.addView(UiKit.text(host, o.label, 13, p.muted, false), UiKit.wide(host, 4));
            b.addView(picker(host, c.name, o, error, changed), UiKit.wide(host, 2));
        }
        b.addView(error, UiKit.wide(host, 2));
    }

    private static Spinner picker(Activity host, String routine, RoutineOptions.Option o, TextView error, Runnable changed) {
        List<String> labels = new ArrayList<>();
        for (String choice : o.choices) labels.add(choice + (choice.equals(o.dflt) ? " (default)" : ""));
        Spinner s = new Spinner(host);
        s.setContentDescription(o.label + " for " + routine);
        s.setAdapter(new ArrayAdapter<>(host, android.R.layout.simple_spinner_dropdown_item, labels));
        s.setSelection(Math.max(0, o.choices.indexOf(o.value)), false);
        s.setOnItemSelectedListener(new AdapterView.OnItemSelectedListener() {
            @Override
            public void onItemSelected(AdapterView<?> parent, View v, int position, long id) {
                String value = o.choices.get(position);
                if (value.equals(o.value)) return;
                String body = "{\"key\":" + JSONObject.quote(o.key) + ",\"value\":" + JSONObject.quote(value) + "}";
                Bg.run(host, () -> NativeApi.post(host, "/api/routines/" + Uri.encode(routine) + "/option", body), (res, e) -> {
                    if (e == null) {
                        o.value = value;
                        changed.run();
                        return;
                    }
                    error.setText(e.getMessage() == null ? "Could not reach the dashboard" : e.getMessage());
                    error.setVisibility(View.VISIBLE);
                    s.setSelection(Math.max(0, o.choices.indexOf(o.value)), false);
                });
            }

            @Override
            public void onNothingSelected(AdapterView<?> parent) {}
        });
        return s;
    }
}
