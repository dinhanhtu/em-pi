package us.ninosh.empi;

import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.view.Gravity;
import android.view.View;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.json.JSONObject;

/** The whole conversation of a session as Markdown on the clipboard (web CopyAll.tsx): one chip and a line that says how it went. */
final class PaneTxCopyAll {
    private static final long NOTE_MS = 3000;
    private static final long ERROR_MS = 6000;

    private final Activity host;
    private final LinearLayout row;
    private final TextView note;
    private TextView chip;
    private Palette p;
    private String id;
    private boolean busy;
    private int generation;

    PaneTxCopyAll(Activity host, Palette p) {
        this.host = host;
        this.p = p;
        row = UiKit.row(host);
        row.setGravity(Gravity.CENTER_VERTICAL);
        note = UiKit.text(host, "", 12, p.muted, false);
        row.addView(note);
        newChip("Copy all");
        row.setVisibility(View.GONE);
    }

    private void newChip(String label) {
        if (chip != null) row.removeView(chip);
        chip = UiKit.chip(host, p, label, p.accentText, false);
        chip.setGravity(Gravity.CENTER);
        chip.setMinHeight(UiKit.dp(host, 44));
        chip.setOnClickListener(v -> copy());
        row.addView(chip, 0, UiKit.lp(-2, -2, 0, 0, UiKit.dp(host, 10), 0));
    }

    View view() {
        return row;
    }

    /** A different session starts over; no session hides the chip. */
    void setSession(String next) {
        generation++;
        id = next;
        busy = false;
        say("", false);
        chip.setText("Copy all");
        row.setVisibility(next == null ? View.GONE : View.VISIBLE);
    }

    void relook(Palette next) {
        p = next;
        newChip(chip.getText().toString());
        note.setTextColor(p.muted);
    }

    private void copy() {
        if (busy || id == null) return;
        int mine = ++generation;
        busy = true;
        chip.setText("Copying\u2026");
        say("", false);
        String path = "/api/sessions/" + id + "?export=md";
        Bg.run(host, () -> new JSONObject(NativeApi.get(host, path)), (out, e) -> {
            if (mine != generation) return;
            busy = false;
            chip.setText("Copy all");
            if (out == null) {
                say(e.getMessage(), true);
                return;
            }
            ClipboardManager cm = (ClipboardManager) host.getSystemService(Context.CLIPBOARD_SERVICE);
            if (cm == null) {
                say("The clipboard is not available.", true);
                return;
            }
            cm.setPrimaryClip(ClipData.newPlainText("em-pi", out.optString("text")));
            int n = out.optInt("messages");
            say("Copied " + n + " message" + (n == 1 ? "" : "s") + (out.optBoolean("complete") ? "" : " (the newest part)"), false);
        });
    }

    private void say(String text, boolean error) {
        note.setText(text);
        note.setTextColor(error ? p.bad : p.muted);
        int mine = generation;
        if (!text.isEmpty()) note.postDelayed(() -> {
            if (mine == generation) note.setText("");
        }, error ? ERROR_MS : NOTE_MS);
    }
}
