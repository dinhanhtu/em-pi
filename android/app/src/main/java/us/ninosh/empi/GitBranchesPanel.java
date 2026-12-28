package us.ninosh.empi;

import android.app.Activity;
import android.text.Editable;
import android.text.TextWatcher;
import android.view.View;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.function.Consumer;

/** Local branches, newest first (web GitBranches.tsx): tap one to switch, or name a new one to create from where HEAD is. */
final class GitBranchesPanel {
    private static final int SEARCH_FROM = 8;


    private static final class Branch {
        final String name;
        final boolean current;
        final String upstream;

        Branch(JSONObject j) {
            name = j.optString("name");
            current = j.optBoolean("current");
            upstream = j.isNull("upstream") ? "" : j.optString("upstream");
        }
    }

    final LinearLayout view;
    private final Activity host;
    private final Palette p;
    private final String base;
    private final Consumer<String> onSwitch;
    private final Consumer<String> onCreate;
    private final EditText name;
    private final EditText filter;
    private final Button create;
    private final LinearLayout list;
    private final List<Branch> branches = new ArrayList<>();
    private String note = "Reading\u2026";
    private boolean busy;

    GitBranchesPanel(Activity host, Palette p, String base, Consumer<String> onSwitch, Consumer<String> onCreate) {
        this.host = host;
        this.p = p;
        this.base = base;
        this.onSwitch = onSwitch;
        this.onCreate = onCreate;
        view = UiKit.column(host);
        view.setVisibility(View.GONE);
        LinearLayout row = UiKit.row(host);
        name = UiKit.field(host, p, "New branch name", false);
        name.setInputType(android.text.InputType.TYPE_CLASS_TEXT | android.text.InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS);
        row.addView(name, new LinearLayout.LayoutParams(0, -2, 1f));
        create = UiKit.button(host, p, "Create", UiKit.PLAIN, v -> onCreate.accept(name.getText().toString()));
        row.addView(create, UiKit.lp(-2, -2, UiKit.dp(host, 6), 0, 0, 0));
        view.addView(row, UiKit.wide(host, 0));
        filter = UiKit.field(host, p, "Filter branches", false);
        filter.setVisibility(View.GONE);
        view.addView(filter, UiKit.wide(host, 6));
        list = UiKit.column(host);
        view.addView(list, UiKit.wide(host, 4));
        TextWatcher redraw = new TextWatcher() {
            @Override
            public void beforeTextChanged(CharSequence s, int a, int b, int c) {}

            @Override
            public void onTextChanged(CharSequence s, int a, int b, int c) {}

            @Override
            public void afterTextChanged(Editable s) {
                draw();
            }
        };
        filter.addTextChangedListener(redraw);
        name.addTextChangedListener(redraw);
        draw();
    }

    void busy(boolean working) {
        busy = working;
        draw();
    }

    /** Opens the panel and reads the branches again. */
    void open() {
        view.setVisibility(View.VISIBLE);
        Bg.run(host, () -> NativeApi.get(host, base + "/branches"), (body, e) -> {
            if (body == null) {
                note = GitLogic.words(e);
            } else {
                try {
                    JSONArray a = new JSONObject(body).getJSONArray("branches");
                    branches.clear();
                    for (int i = 0; i < a.length(); i++) branches.add(new Branch(a.getJSONObject(i)));
                    note = branches.isEmpty() ? "No branches." : null;
                } catch (org.json.JSONException bad) {
                    note = "The server's answer was not understood.";
                }
            }
            draw();
        });
    }

    /** A switch or a new branch went through: the panel is shut and the name box emptied. */
    void done() {
        name.setText("");
        view.setVisibility(View.GONE);
    }

    boolean isOpen() {
        return view.getVisibility() == View.VISIBLE;
    }

    private void draw() {
        create.setEnabled(!busy && !name.getText().toString().trim().isEmpty());
        filter.setVisibility(branches.size() > SEARCH_FROM || filter.getText().length() > 0 ? View.VISIBLE : View.GONE);
        list.removeAllViews();
        if (note != null) list.addView(UiKit.text(host, note, 13, p.muted, false));
        String[] words = filter.getText().toString().trim().toLowerCase(Locale.ROOT).split("\\s+");
        int shown = 0;
        for (Branch b : branches) {
            String hay = (b.name + " " + b.upstream).toLowerCase(Locale.ROOT);
            boolean all = true;
            for (String w : words) all &= w.isEmpty() || hay.contains(w);
            if (!all) continue;
            shown++;
            Button row = UiKit.button(host, p, b.name + (b.current ? "  \u00b7 current" : b.upstream.isEmpty() ? "" : "  \u00b7 " + b.upstream), b.current ? UiKit.PRIMARY : UiKit.PLAIN, v -> onSwitch.accept(b.name));
            row.setGravity(android.view.Gravity.START | android.view.Gravity.CENTER_VERTICAL);
            row.setEnabled(!busy && !b.current);
            list.addView(row, UiKit.wide(host, 4));
        }
        if (note == null && shown == 0) list.addView(UiKit.text(host, "No branch matches.", 13, p.muted, false));
    }
}
