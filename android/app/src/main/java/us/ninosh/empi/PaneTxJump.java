package us.ninosh.empi;

import android.app.Activity;
import android.app.DatePickerDialog;
import android.app.TimePickerDialog;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;

import org.json.JSONException;
import org.json.JSONObject;

import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;

/** Open the session at a moment (web JumpTime.tsx): a date and time, or a shortcut; the server finds the first message at or after it. */
final class PaneTxJump {
    private static final long HOUR_MS = 3600_000L;
    private static final long DAY_MS = 24 * HOUR_MS;

    private final Activity host;
    private final PaneTxSearch.Picker picker;
    private final LinearLayout box;
    private Palette p;
    private String id;
    /** The times of the session's first and last message; null until the server has said. */
    private long[] span;
    private long chosen = -1;
    private boolean busy;
    private String error;

    PaneTxJump(Activity host, Palette p, PaneTxSearch.Picker picker) {
        this.host = host;
        this.p = p;
        this.picker = picker;
        box = UiKit.column(host);
        box.setPadding(UiKit.dp(host, 12), 0, UiKit.dp(host, 12), UiKit.dp(host, 8));
        draw();
    }

    View view() {
        return box;
    }

    void relook(Palette next) {
        p = next;
        draw();
    }

    /** The span is read when the search opens; another session's is not this one's. */
    void open(String sessionId) {
        if (!sessionId.equals(id)) {
            id = sessionId;
            span = null;
            chosen = -1;
            error = null;
            draw();
        }
        if (span != null) return;
        Bg.run(host, () -> parseSpan(NativeApi.get(host, "/api/sessions/" + sessionId + "?span=1")), (s, e) -> {
            if (s == null || !sessionId.equals(id)) return;
            span = s;
            if (chosen < 0) chosen = s[1];
            draw();
        });
    }

    static long[] parseSpan(String json) throws JSONException {
        JSONObject o = new JSONObject(json);
        return new long[] {Instant.parse(o.getString("first")).toEpochMilli(), Instant.parse(o.getString("last")).toEpochMilli()};
    }

    /** `agoMs` before the session's last message, or before now when its span is not known; never before 1970. */
    static long ago(long[] span, long now, long agoMs) {
        return Math.max(0, (span == null ? now : span[1]) - agoMs);
    }

    private static String stamp(long ms) {
        return PaneTxFoot.stamp(Instant.ofEpochMilli(ms).toString());
    }

    private void jump(long ms) {
        String asked = id;
        busy = true;
        error = null;
        draw();
        Bg.run(host, () -> new PaneTxAnswer.Hit(new JSONObject(NativeApi.get(host, "/api/sessions/" + asked + "?time=" + ms))), (hit, e) -> {
            if (!asked.equals(id)) return;
            busy = false;
            if (hit != null) picker.pick(hit.id, hit.at, null);
            else error = e == null ? "Could not jump." : e.getMessage();
            draw();
        });
    }

    private void pickDate() {
        LocalDateTime at = LocalDateTime.ofInstant(Instant.ofEpochMilli(chosen < 0 ? System.currentTimeMillis() : chosen), ZoneId.systemDefault());
        DatePickerDialog dates = new DatePickerDialog(host, (v, y, m, d) -> new TimePickerDialog(host, (t, h, min) -> {
            chosen = LocalDateTime.of(y, m + 1, d, h, min).atZone(ZoneId.systemDefault()).toInstant().toEpochMilli();
            error = null;
            draw();
        }, at.getHour(), at.getMinute(), true).show(), at.getYear(), at.getMonthValue() - 1, at.getDayOfMonth());
        if (span != null) {
            dates.getDatePicker().setMinDate(span[0]);
            dates.getDatePicker().setMaxDate(span[1]);
        }
        dates.show();
    }

    private void draw() {
        box.removeAllViews();
        box.addView(UiKit.text(host, "Jump to a time", 13, p.muted, false));
        LinearLayout row = UiKit.row(host);
        row.setGravity(Gravity.CENTER_VERTICAL);
        Button when = UiKit.button(host, p, chosen < 0 ? "Pick date and time" : stamp(chosen), UiKit.PLAIN, v -> pickDate());
        when.setContentDescription("Jump to a date and time");
        row.addView(when, new LinearLayout.LayoutParams(0, -2, 1));
        Button go = UiKit.button(host, p, "Go", UiKit.PRIMARY, v -> {
            if (chosen < 0) {
                error = "Pick a date and time.";
                draw();
            } else jump(chosen);
        });
        go.setContentDescription("Jump to that time");
        go.setEnabled(!busy);
        row.addView(go, UiKit.lp(-2, -2, UiKit.dp(host, 8), 0, 0, 0));
        box.addView(row);
        LinearLayout presets = UiKit.row(host);
        String[] labels = {"Start", "An hour ago", "A day ago"};
        long[] agos = {-1, HOUR_MS, DAY_MS};
        for (int i = 0; i < labels.length; i++) {
            long back = agos[i];
            Button b = UiKit.button(host, p, labels[i], UiKit.PLAIN, v -> jump(back < 0 ? 0 : ago(span, System.currentTimeMillis(), back)));
            b.setEnabled(!busy);
            presets.addView(b, UiKit.lp(-2, -2, 0, 0, UiKit.dp(host, 6), 0));
        }
        box.addView(presets);
        if (span != null) box.addView(UiKit.text(host, stamp(span[0]) + " to " + stamp(span[1]), 12, p.muted, false));
        if (error != null) box.addView(PaneTxFoot.note(host, error, p.bad));
    }
}
