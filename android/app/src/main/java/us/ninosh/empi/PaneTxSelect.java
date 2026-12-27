package us.ninosh.empi;

import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

/**
 * Select text (web SelectBar.tsx): while it is on, the transcript stands still and its plain text can be selected
 * with the phone's own handles; Copy all takes every message shown.
 */
final class PaneTxSelect {
    private final Activity host;
    private final ViewGroup items;
    private final Runnable done;
    private final LinearLayout bar;
    private Palette p;
    private TextView hint;

    PaneTxSelect(Activity host, Palette p, ViewGroup items, Runnable done) {
        this.host = host;
        this.p = p;
        this.items = items;
        this.done = done;
        bar = UiKit.row(host);
        bar.setVisibility(View.GONE);
        draw();
    }

    View view() {
        return bar;
    }

    void relook(Palette next) {
        p = next;
        draw();
    }

    boolean isOn() {
        return bar.getVisibility() == View.VISIBLE;
    }

    void start() {
        hint.setText("Paused: touch and hold text to select");
        bar.setVisibility(View.VISIBLE);
        enable();
    }

    /** The caller draws the messages afresh, which is what makes them plain again. */
    void stop() {
        bar.setVisibility(View.GONE);
    }

    /** Messages drawn while selecting are selectable too. */
    void enable() {
        walk(items, v -> v.setTextIsSelectable(true));
    }

    private void draw() {
        bar.removeAllViews();
        bar.setGravity(Gravity.CENTER_VERTICAL);
        bar.setBackground(UiKit.shape(host, p.sheet, p.border, 0, 0));
        bar.setPadding(UiKit.dp(host, 14), UiKit.dp(host, 4), UiKit.dp(host, 6), UiKit.dp(host, 4));
        hint = UiKit.text(host, hint == null ? "" : hint.getText().toString(), 12, p.muted, false);
        bar.addView(hint, new LinearLayout.LayoutParams(0, -2, 1));
        Button copy = UiKit.button(host, p, "Copy all", UiKit.PLAIN, v -> copyAll());
        copy.setContentDescription("Copy every message shown");
        bar.addView(copy);
        bar.addView(UiKit.button(host, p, "Done", UiKit.PRIMARY, v -> done.run()));
    }

    private void copyAll() {
        StringBuilder out = new StringBuilder();
        walk(items, v -> {
            if (out.length() > 0) out.append("\n\n");
            out.append(v.getText());
        });
        ClipboardManager cm = (ClipboardManager) host.getSystemService(Context.CLIPBOARD_SERVICE);
        if (cm == null) {
            hint.setText("The clipboard is not available.");
            return;
        }
        cm.setPrimaryClip(ClipData.newPlainText("em-pi", out.toString()));
        hint.setText("Copied " + out.length() + " characters");
    }

    private interface Each {
        void with(TextView v);
    }

    /** Plain text only: a button or anything that does something when tapped keeps doing it. */
    private static void walk(View v, Each each) {
        if (v instanceof TextView) {
            if (!(v instanceof Button) && !v.hasOnClickListeners() && ((TextView) v).length() > 0) each.with((TextView) v);
            return;
        }
        if (!(v instanceof ViewGroup)) return;
        ViewGroup g = (ViewGroup) v;
        for (int i = 0; i < g.getChildCount(); i++) walk(g.getChildAt(i), each);
    }
}
