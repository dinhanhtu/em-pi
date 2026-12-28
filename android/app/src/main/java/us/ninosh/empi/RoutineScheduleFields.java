package us.ninosh.empi;

import android.app.Activity;
import android.text.Editable;
import android.text.TextWatcher;
import android.view.View;
import android.widget.EditText;
import android.widget.LinearLayout;

import java.util.ArrayList;
import java.util.List;
import java.util.function.Consumer;
import java.util.function.Supplier;

/** "Schedule and time limits": days, time windows, repeat and each step's limit, written into the file text as they change (web RoutineForm). */
final class RoutineScheduleFields {
    private final Activity host;
    private final Palette p;
    private final Supplier<String> text;
    private final Consumer<String> write;
    private final LinearLayout root;
    private final LinearLayout body;
    private boolean open;

    RoutineScheduleFields(Activity host, Palette p, Supplier<String> text, Consumer<String> write) {
        this.host = host;
        this.p = p;
        this.text = text;
        this.write = write;
        root = UiKit.column(host);
        body = UiKit.column(host);
        reload();
    }

    View view() {
        return root;
    }

    /** The text changed from outside (an agent wrote it, or the file was edited by hand): read the values again. */
    void reload() {
        root.removeAllViews();
        root.addView(UiKit.button(host, p, "Schedule and time limits " + (open ? "\u25b4" : "\u25be"), UiKit.PLAIN, v -> {
            open = !open;
            reload();
        }), UiKit.wide(host, 6));
        body.removeAllViews();
        if (!open) return;
        root.addView(body, UiKit.wide(host, 4));
        RoutineYaml.Form form = RoutineYaml.read(text.get());
        body.addView(UiKit.text(host, "Days (none picked means every day)", 13, p.muted, false));
        LinearLayout[] rows = {UiKit.row(host), UiKit.row(host)};
        for (String d : RoutineYaml.DAYS) {
            boolean on = form.days.contains(d);
            android.widget.Button b = UiKit.button(host, p, d, on ? UiKit.PRIMARY : UiKit.PLAIN, v -> {
                if (on) form.days.remove(d); else form.days.add(d);
                List<String> ordered = new ArrayList<>();
                for (String x : RoutineYaml.DAYS) if (form.days.contains(x)) ordered.add(x);
                form.days = ordered;
                write.accept(RoutineYaml.apply(text.get(), form));
                reload();
            });
            // seven buttons at their usual width would not fit a phone in one row
            b.setMinWidth(0);
            LinearLayout.LayoutParams lp = UiKit.lp(0, LinearLayout.LayoutParams.WRAP_CONTENT, 0, 0, UiKit.dp(host, 4), UiKit.dp(host, 4));
            lp.weight = 1;
            rows[RoutineYaml.DAYS.indexOf(d) < 4 ? 0 : 1].addView(b, lp);
        }
        body.addView(rows[0], UiKit.wide(host, 4));
        body.addView(rows[1], UiKit.wide(host, 0));
        body.addView(field("Time windows, like 09:00-12:00, 13:00-17:00 (up to 4)", String.join(", ", form.windows), s -> {
            form.windows = new ArrayList<>();
            for (String w : s.split("[,\\s]+")) if (!w.isEmpty() && form.windows.size() < 4) form.windows.add(w);
        }, form), UiKit.wide(host, 8));
        body.addView(field("Repeat every (like 2h or 30m)", form.repeat, s -> form.repeat = s, form), UiKit.wide(host, 8));
        for (RoutineYaml.Step s : form.steps) {
            body.addView(field("Time limit of " + s.id + (s.gate ? " \u00b7 waits for you" : "") + " (like 20m)", s.timeout, v -> s.timeout = v, form), UiKit.wide(host, 8));
        }
        body.addView(UiKit.text(host, "Check shows whether em accepts the values.", 13, p.muted, false), UiKit.wide(host, 6));
    }

    private View field(String label, String value, Consumer<String> set, RoutineYaml.Form form) {
        LinearLayout box = UiKit.column(host);
        box.addView(UiKit.text(host, label, 13, p.muted, false));
        EditText e = UiKit.field(host, p, "", false);
        e.setSingleLine(true);
        e.setInputType(android.text.InputType.TYPE_CLASS_TEXT | android.text.InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS);
        e.setText(value);
        e.addTextChangedListener(new TextWatcher() {
            @Override
            public void beforeTextChanged(CharSequence s, int a, int b, int c) {}

            @Override
            public void onTextChanged(CharSequence s, int a, int b, int c) {}

            @Override
            public void afterTextChanged(Editable s) {
                set.accept(s.toString());
                write.accept(RoutineYaml.apply(text.get(), form));
            }
        });
        box.addView(e, UiKit.wide(host, 2));
        return box;
    }
}
