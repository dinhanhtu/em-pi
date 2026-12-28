package us.ninosh.empi;

import android.app.Activity;
import android.app.TimePickerDialog;
import android.text.InputType;
import android.view.View;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.TimeZone;

/**
 * The server-wide part of the notification settings (web DigestSettings.tsx and QuotaLevel): the daily summary with its
 * time and cost limits, and the percent left at which a quota warning is pushed. Each change is saved at once.
 */
final class DigestPanel {
    private final Activity host;
    private Palette p;
    private final LinearLayout root;
    private JSONObject digest;
    private JSONArray levels;
    private int level;
    private String note = "";
    private boolean noteBad;
    private TextView noteView;

    DigestPanel(Activity host, Palette p) {
        this.host = host;
        this.p = p;
        root = UiKit.column(host);
    }

    View view() {
        return root;
    }

    void relook(Palette next) {
        p = next;
        draw();
    }

    void load() {
        Bg.run(host, () -> new String[] {NativeApi.get(host, "/api/digest"), NativeApi.get(host, "/api/quota/level")}, (got, e) -> {
            if (got == null) {
                say(e.getMessage(), true);
                draw();
                return;
            }
            try {
                digest = new JSONObject(got[0]);
                JSONObject q = new JSONObject(got[1]);
                levels = q.getJSONArray("levels");
                level = q.getInt("level");
                note = "";
            } catch (JSONException bad) {
                say("The server's answer was not understood.", true);
                draw();
                return;
            }
            draw();
        });
    }

    /** Shows a message in place: redrawing would drop a limit box the person is typing in. */
    private void say(String text, boolean bad) {
        note = text == null ? "" : text;
        noteBad = bad;
        paintNote();
    }

    private void paintNote() {
        if (noteView == null) return;
        noteView.setText(note);
        noteView.setTextColor(noteBad ? p.bad : p.muted);
        noteView.setVisibility(note.isEmpty() ? View.GONE : View.VISIBLE);
    }

    private void draw() {
        root.removeAllViews();
        root.addView(UiKit.text(host, "Daily summary and quota", 13, p.muted, true));
        noteView = UiKit.text(host, "", 13, p.muted, false);
        root.addView(noteView, UiKit.wide(host, 4));
        paintNote();
        if (digest == null) return;
        root.addView(NotifySettings.check(host, p, "Send a summary every day \u00b7 today's cost, tokens and requests per agent", digest.optBoolean("enabled"), on -> save("enabled", on)), UiKit.wide(host, 4));
        LinearLayout when = UiKit.row(host);
        String at = digest.optString("time", "08:00");
        Button time = UiKit.button(host, p, "At " + at, UiKit.PLAIN, v -> new TimePickerDialog(host,
            (picker, h, m) -> save("time", NotifyPrefsLogic.time(h, m)), NotifyPrefsLogic.hour(at), NotifyPrefsLogic.minute(at), true).show());
        time.setContentDescription("Time of the daily summary");
        when.addView(time);
        when.addView(UiKit.button(host, p, "Send now", UiKit.PLAIN, v -> sendNow()), UiKit.lp(-2, -2, UiKit.dp(host, 8), 0, 0, 0));
        root.addView(when, UiKit.wide(host, 2));
        amount("Warn when a day's cost passes $", "budget");
        amount("Warn when one routine's day passes $", "routineBudget");
        root.addView(UiKit.text(host, "Warn a quota at this much left (all devices)", 13, p.text, false), UiKit.wide(host, 12));
        LinearLayout choices = UiKit.row(host);
        for (int i = 0; i < levels.length(); i++) {
            int n = levels.optInt(i);
            choices.addView(UiKit.button(host, p, n + "%", n == level ? UiKit.PRIMARY : UiKit.PLAIN, v -> chooseLevel(n)), UiKit.lp(-2, -2, 0, 0, UiKit.dp(host, 6), 0));
        }
        root.addView(choices, UiKit.wide(host, 4));
    }

    /** A dollar limit box: it saves when it loses focus; empty means off. */
    private void amount(String words, String field) {
        root.addView(UiKit.text(host, words, 13, p.text, false), UiKit.wide(host, 12));
        EditText box = UiKit.field(host, p, "off", false);
        box.setInputType(InputType.TYPE_CLASS_NUMBER | InputType.TYPE_NUMBER_FLAG_DECIMAL);
        box.setText(NotifyPrefsLogic.shown(digest, field));
        box.setOnFocusChangeListener((v, focus) -> {
            if (!focus) commit(field, box);
        });
        root.addView(box, UiKit.wide(host, 4));
    }

    private void commit(String field, EditText box) {
        Double v = NotifyPrefsLogic.dollars(box.getText().toString());
        if (v != null && v.isNaN()) {
            box.setText(NotifyPrefsLogic.shown(digest, field));
            say("A limit is a number above 0, or empty for off.", true);
            return;
        }
        String shown = NotifyPrefsLogic.shown(digest, field);
        String typed = v == null ? "" : NotifyPrefsLogic.shown(v);
        if (!typed.equals(shown)) save(field, v);
    }

    private void save(String field, Object value) {
        String body;
        try {
            body = NotifyPrefsLogic.digestBody(digest, field, value, TimeZone.getDefault().getID());
        } catch (JSONException e) {
            say("The settings could not be read.", true);
            return;
        }
        Bg.run(host, () -> NativeApi.post(host, "/api/digest", body), (got, e) -> {
            if (got == null) {
                say(e.getMessage(), true);
                return;
            }
            try {
                digest = new JSONObject(got);
                say("", false);
            } catch (JSONException bad) {
                say("The server's answer was not understood.", true);
            }
        });
    }

    private void sendNow() {
        Bg.run(host, () -> NativeApi.post(host, "/api/digest/test", "{}"), (got, e) -> {
            try {
                say(got == null ? e.getMessage() : NotifyPrefsLogic.testNote(new JSONObject(got).optInt("sent")), got == null);
            } catch (JSONException bad) {
                say("The server's answer was not understood.", true);
            }
        });
    }

    private void chooseLevel(int n) {
        Bg.run(host, () -> NativeApi.post(host, "/api/quota/level", NotifyPrefsLogic.levelBody(n)), (got, e) -> {
            if (got == null) {
                say(e.getMessage(), true);
                return;
            }
            level = n;
            say("", false);
            draw();
        });
    }
}
