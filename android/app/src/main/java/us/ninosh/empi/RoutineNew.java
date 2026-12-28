package us.ninosh.empi;

import android.app.Activity;
import android.graphics.Typeface;
import android.text.Editable;
import android.text.InputType;
import android.text.TextWatcher;
import android.view.View;
import android.widget.ArrayAdapter;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.Spinner;
import android.widget.TextView;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;
import java.util.function.Consumer;

/** "New routine": a name, a project, and a routine an agent writes from plain words; nothing is saved until Create (web NewRoutine). */
final class RoutineNew {
    private static final String NONE = "None (a personal routine)";

    private final Activity host;
    private final LinearLayout root;
    private final LinearLayout form;
    private final View open;
    private final EditText name;
    private final Spinner project;
    private final TextView hint;
    private final TextView error;
    private final RoutineAsk ask;
    private final LinearLayout draftBox;
    private final EditText draft;
    private final List<String> folders = new ArrayList<>();
    private final Consumer<String> created;
    private boolean loaded;

    RoutineNew(Activity host, Palette p, Consumer<String> created) {
        this.host = host;
        this.created = created;
        root = UiKit.column(host);
        form = UiKit.column(host);
        form.setVisibility(View.GONE);
        open = UiKit.button(host, p, "New routine", UiKit.PLAIN, v -> show(true));
        root.addView(open, UiKit.wide(host, 10));
        root.addView(form);
        name = UiKit.field(host, p, "Name, e.g. koufu daily tasks", false);
        name.setSingleLine(true);
        form.addView(UiKit.text(host, "New routine", 16, p.text, true), UiKit.wide(host, 6));
        form.addView(name, UiKit.wide(host, 6));
        form.addView(UiKit.text(host, "For project", 13, p.muted, false), UiKit.wide(host, 8));
        project = new Spinner(host);
        project.setAdapter(new ArrayAdapter<>(host, android.R.layout.simple_spinner_dropdown_item, new String[] {NONE}));
        form.addView(project, UiKit.wide(host, 2));
        hint = UiKit.text(host, "", 13, p.muted, false);
        form.addView(hint, UiKit.wide(host, 4));
        ask = new RoutineAsk(host, p, "Say what it should do", "e.g. every weekday at 9, run the tests in ~/code/shop and ask me before it deploys", "", () -> null, () -> slug().isEmpty() ? null : slug(), this::folder, (yaml, note) -> drafted(yaml));
        form.addView(ask.view(), UiKit.wide(host, 6));
        draftBox = UiKit.column(host);
        draft = UiKit.field(host, p, "", true);
        draft.setTypeface(Typeface.MONOSPACE);
        draft.setTextSize(12);
        draft.setMinLines(14);
        draft.setHorizontallyScrolling(true);
        draft.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_MULTI_LINE | InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS);
        draftBox.addView(draft);
        draftBox.addView(UiKit.text(host, "Nothing is saved yet. Create it when it reads right; it can be changed after.", 13, p.muted, false), UiKit.wide(host, 4));
        draftBox.addView(UiKit.bar(host, UiKit.button(host, p, "Create routine", UiKit.PRIMARY, v -> create()), UiKit.button(host, p, "Discard", UiKit.PLAIN, v -> discard())), UiKit.wide(host, 6));
        draftBox.setVisibility(View.GONE);
        form.addView(draftBox, UiKit.wide(host, 6));
        error = UiKit.text(host, "", 13, p.bad, false);
        error.setVisibility(View.GONE);
        form.addView(error, UiKit.wide(host, 4));
        form.addView(UiKit.bar(host, UiKit.button(host, p, "Cancel", UiKit.PLAIN, v -> show(false))), UiKit.wide(host, 4));
        name.addTextChangedListener(new TextWatcher() {
            @Override
            public void beforeTextChanged(CharSequence s, int a, int b, int c) {}

            @Override
            public void onTextChanged(CharSequence s, int a, int b, int c) {}

            @Override
            public void afterTextChanged(Editable s) {
                named();
            }
        });
        named();
    }

    View view() {
        return root;
    }

    private String slug() {
        return RoutineEditText.slug(name.getText().toString());
    }

    private String folder() {
        int at = project.getSelectedItemPosition();
        return at <= 0 || at > folders.size() ? null : folders.get(at - 1);
    }

    private void named() {
        String typed = name.getText().toString().trim();
        String slug = slug();
        boolean drafted = draftBox.getVisibility() == View.VISIBLE;
        hint.setText(typed.isEmpty() ? "" : slug.isEmpty() ? "Use letters or digits in the name." : slug.equals(typed) ? "" : "The file will be called " + slug + ".yml");
        ask.view().setVisibility(!slug.isEmpty() && !drafted ? View.VISIBLE : View.GONE);
    }

    /** A project folder was added or taken off, so the next time the form opens it asks again. */
    void refresh() {
        loaded = false;
    }

    private void show(boolean on) {
        form.setVisibility(on ? View.VISIBLE : View.GONE);
        open.setVisibility(on ? View.GONE : View.VISIBLE);
        error.setVisibility(View.GONE);
        if (!on) {
            ask.stop();
            return;
        }
        if (loaded) return;
        Bg.run(host, () -> new JSONObject(NativeApi.get(host, "/api/routines/projects")), (j, e) -> {
            if (e != null) {
                error.setText(e.getMessage() == null ? "Could not reach the dashboard" : e.getMessage());
                error.setVisibility(View.VISIBLE);
                return;
            }
            loaded = true;
            folders.clear();
            List<String> labels = new ArrayList<>();
            labels.add(NONE);
            for (String key : new String[] {"current", "projects", "candidates"}) {
                JSONArray list = j.optJSONArray(key);
                if (list == null && j.isNull(key)) continue;
                int n = list == null ? 1 : list.length();
                for (int i = 0; i < n; i++) {
                    String f = list == null ? j.optString(key) : list.optString(i);
                    if (f.isEmpty() || folders.contains(f)) continue;
                    folders.add(f);
                    labels.add(InboxScope.projectName(f) + (key.equals("candidates") ? " (open in a terminal, will be added)" : ""));
                }
            }
            project.setAdapter(new ArrayAdapter<>(host, android.R.layout.simple_spinner_dropdown_item, labels));
        });
    }

    /** The agent's text is shown to read and change; the project can no longer change under it. */
    private void drafted(String yaml) {
        draft.setText(yaml);
        draftBox.setVisibility(View.VISIBLE);
        ask.view().setVisibility(View.GONE);
        project.setEnabled(false);
    }

    private void discard() {
        draft.setText("");
        draftBox.setVisibility(View.GONE);
        project.setEnabled(true);
        named();
    }

    private void create() {
        error.setVisibility(View.GONE);
        RoutineFileOps.create(host, slug(), draft.getText().toString(), folder(), (file, e) -> {
            if (e != null) {
                error.setText(e.getMessage() == null ? "Could not reach the dashboard" : e.getMessage());
                error.setVisibility(View.VISIBLE);
                return;
            }
            name.setText("");
            discard();
            show(false);
            created.accept(file);
        });
    }
}
