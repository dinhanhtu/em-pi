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

/**
 * The whole conversation of a session as Markdown (web CopyAll.tsx): shut it is one "Export" chip; a tap lists Copy all
 * (to the clipboard) and Download .md (to the Downloads folder), and using one shuts it. A line says how it went.
 */
final class PaneTxCopyAll {
    private static final long NOTE_MS = 3000;
    private static final long ERROR_MS = 6000;

    private final Activity host;
    private final LinearLayout row;
    private final TextView note;
    private Palette p;
    private String id;
    private String title = "";
    private boolean open;
    private boolean busy;
    private int generation;

    PaneTxCopyAll(Activity host, Palette p) {
        this.host = host;
        this.p = p;
        row = UiKit.row(host);
        row.setGravity(Gravity.CENTER_VERTICAL);
        note = UiKit.text(host, "", 12, p.muted, false);
        draw();
        row.setVisibility(View.GONE);
    }

    View view() {
        return row;
    }

    /** A different session starts over; no session hides the chips. */
    void setSession(String next) {
        generation++;
        id = next;
        title = "";
        busy = false;
        open = false;
        say("", false);
        draw();
        row.setVisibility(next == null ? View.GONE : View.VISIBLE);
    }

    /** Names the downloaded file; known once the first page of the session is in. */
    void setTitle(String next) {
        title = next == null ? "" : next;
    }

    void relook(Palette next) {
        p = next;
        note.setTextColor(p.muted);
        draw();
    }

    private void draw() {
        row.removeAllViews();
        if (open) {
            add("Copy all", v -> copy());
            add("Download .md", v -> download());
            TextView close = add("\u00d7", v -> shut());
            close.setContentDescription("Hide the list");
        } else {
            add(busy ? "Copying\u2026" : "Export \u25be", v -> {
                if (busy) return;
                open = true;
                draw();
            });
        }
        row.addView(note);
    }

    private TextView add(String label, View.OnClickListener click) {
        TextView chip = UiKit.chip(host, p, label, p.accentText, false);
        chip.setGravity(Gravity.CENTER);
        chip.setMinHeight(UiKit.dp(host, 44));
        chip.setOnClickListener(click);
        row.addView(chip, UiKit.lp(-2, -2, 0, 0, UiKit.dp(host, 10), 0));
        return chip;
    }

    private void shut() {
        open = false;
        draw();
    }

    private void copy() {
        if (busy || id == null) return;
        shut();
        int mine = ++generation;
        busy = true;
        draw();
        say("", false);
        String path = "/api/sessions/" + id + "?export=md";
        Bg.run(host, () -> new JSONObject(NativeApi.get(host, path)), (out, e) -> {
            if (mine != generation) return;
            busy = false;
            draw();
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
            say("Copied " + n + " message" + (n == 1 ? "" : "s") + (out.optBoolean("complete") ? "" : " (the newest part: Download has more)"), false);
        });
    }

    private void download() {
        if (id == null) return;
        shut();
        int mine = generation;
        say("", false);
        PaneTxDownload.start(host, id, title, (name, e) -> {
            if (mine != generation) return;
            if (name == null) say("Could not save the file: " + e.getMessage(), true);
            else say("Saving " + name + " to Downloads", false);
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
