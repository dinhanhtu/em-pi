package us.ninosh.empi;

import android.app.Activity;
import android.text.Editable;
import android.text.TextWatcher;
import android.view.MotionEvent;
import android.view.View;
import android.widget.EditText;
import android.widget.HorizontalScrollView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import org.json.JSONArray;

import java.util.ArrayList;
import java.util.List;

/**
 * A model name box (web/src/ui/ModelField.tsx): free text, with omp's models offered as a chip per provider and the rows that
 * match what is typed. The list is asked of the server once and kept for the app's run, whichever box asks first.
 */
final class BulkModelField {
    private static List<String> cached;
    private static boolean asking;

    final LinearLayout view;
    private final Activity host;
    private final Palette p;
    private final EditText input;
    private final LinearLayout pick;
    private final LinearLayout chips;
    private final LinearLayout rows;
    private boolean open;
    private boolean setting;
    private final Runnable changed;

    /** `changed` runs after each edit of the text, so the form around the box can enable its button. */
    BulkModelField(Activity host, Palette p, String label, String placeholder, Runnable changed) {
        this.host = host;
        this.p = p;
        this.changed = changed;
        view = UiKit.column(host);
        view.addView(UiKit.text(host, label, 13, p.muted, true));
        input = UiKit.field(host, p, placeholder, false);
        input.setSingleLine();
        input.setInputType(android.text.InputType.TYPE_CLASS_TEXT | android.text.InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS | android.text.InputType.TYPE_TEXT_VARIATION_VISIBLE_PASSWORD);
        view.addView(input, UiKit.wide(host, 4));
        pick = UiKit.column(host);
        pick.setVisibility(View.GONE);
        HorizontalScrollView scroll = new HorizontalScrollView(host);
        scroll.setHorizontalScrollBarEnabled(false);
        chips = UiKit.row(host);
        scroll.addView(chips);
        pick.addView(scroll, UiKit.wide(host, 6));
        ScrollView list = new ScrollView(host);
        rows = UiKit.column(host);
        list.addView(rows);
        // the page scrolls too: a drag inside the list moves the list, not the page
        list.setOnTouchListener((v, e) -> {
            v.getParent().requestDisallowInterceptTouchEvent(e.getAction() != MotionEvent.ACTION_UP && e.getAction() != MotionEvent.ACTION_CANCEL);
            return false;
        });
        pick.addView(list, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, UiKit.dp(host, 220)));
        view.addView(pick, UiKit.wide(host, 4));
        input.setOnFocusChangeListener((v, focus) -> {
            if (focus) {
                load();
                open = true;
                draw();
            } else {
                v.postDelayed(() -> {
                    open = false;
                    draw();
                }, 120);
            }
        });
        input.addTextChangedListener(new TextWatcher() {
            @Override
            public void beforeTextChanged(CharSequence s, int start, int count, int after) {}

            @Override
            public void onTextChanged(CharSequence s, int start, int before, int count) {}

            @Override
            public void afterTextChanged(Editable s) {
                if (!setting) draw();
                changed.run();
            }
        });
    }

    String value() {
        return input.getText().toString();
    }

    void set(String v) {
        setting = true;
        input.setText(v);
        input.setSelection(v.length());
        setting = false;
        draw();
        changed.run();
    }

    void enable(boolean on) {
        input.setEnabled(on);
    }

    private void load() {
        if (cached != null || asking) return;
        asking = true;
        Bg.run(host, () -> {
            JSONArray a = new org.json.JSONObject(NativeApi.get(host, "/api/routines/models")).getJSONArray("models");
            List<String> out = new ArrayList<>();
            for (int i = 0; i < a.length(); i++) out.add(a.getString(i));
            return out;
        }, (models, e) -> {
            asking = false;
            // an unreachable list only costs the suggestions: any name omp takes still works typed
            if (models != null) cached = models;
            draw();
        });
    }

    private void draw() {
        boolean show = open && cached != null && !cached.isEmpty();
        pick.setVisibility(show ? View.VISIBLE : View.GONE);
        if (!show) return;
        String now = value();
        chips.removeAllViews();
        for (String prov : BulkModelLogic.providers(cached, 6)) {
            chips.addView(PaneListChips.chip(host, p, prov, BulkModelLogic.providerOf(now).equals(prov), v -> set(prov + "/")), UiKit.lp(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT, 0, 0, UiKit.dp(host, 8), 0));
        }
        rows.removeAllViews();
        List<String> hits = BulkModelLogic.matches(cached, now, 20);
        for (String m : hits) {
            String prov = BulkModelLogic.providerOf(m);
            TextView r = UiKit.text(host, (prov.isEmpty() ? "" : prov + "  ") + (prov.isEmpty() ? m : m.substring(prov.length() + 1)), 14, m.equals(now) ? p.accentText : p.text, m.equals(now));
            r.setMinHeight(UiKit.dp(host, 44));
            r.setGravity(android.view.Gravity.CENTER_VERTICAL);
            r.setOnClickListener(v -> {
                set(m);
                open = false;
                draw();
            });
            rows.addView(r);
        }
        if (hits.isEmpty()) rows.addView(UiKit.text(host, "No model matches. Any name omp takes works: type it.", 13, p.muted, false));
    }
}
