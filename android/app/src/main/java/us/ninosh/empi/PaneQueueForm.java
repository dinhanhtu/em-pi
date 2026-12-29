package us.ninosh.empi;

import android.app.Activity;
import android.app.TimePickerDialog;
import android.text.Editable;
import android.text.TextWatcher;
import android.view.View;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.RadioButton;
import android.widget.TextView;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.text.DateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import java.util.TimeZone;

/**
 * The form of the Later panel (web QueuePanel): a message, its pictures, and when to send it (when the agent is idle, in 30
 * minutes or an hour, at a clock time, or when a quota window resets). The quota resets come from the pane's account, read
 * while the form is open.
 */
final class PaneQueueForm {
    private static final String IDLE = "idle";
    private static final String IN30 = "in30";
    private static final String IN60 = "in60";
    private static final String CLOCK = "clock";

    private final Activity host;
    private final Palette p;
    private final Runnable added;
    private final LinearLayout root;
    private final EditText text;
    private final ComposeAttach attach;
    private final LinearLayout choices;
    private final TextView note;
    private final TextView error;
    private final Button add;
    private final List<long[]> windows = new ArrayList<>();
    private final List<String> windowKeys = new ArrayList<>();
    private String paneId;
    private String picked = IDLE;
    private String hhmm = "09:00";
    private long accountAt;
    private boolean busy;

    /** `added`: a message was queued, so the list should be read again. */
    PaneQueueForm(Activity host, Palette p, Runnable added) {
        this.host = host;
        this.p = p;
        this.added = added;
        root = UiKit.column(host);
        GhostBox ghost = new GhostBox(host, p, "Message to send later", true).checked();
        text = ghost.field();
        attach = new ComposeAttach(host, p, this::draw);
        choices = UiKit.column(host);
        note = UiKit.text(host, "", 12, p.muted, false);
        error = UiKit.text(host, "", 13, p.bad, false);
        add = UiKit.button(host, p, "Queue message", UiKit.PRIMARY, v -> add());
        Button clip = UiKit.button(host, p, "AA", UiKit.PLAIN, v -> attach.pick());
        clip.setText(UiKit.picture(host, R.drawable.ic_attach, p.text));
        clip.setContentDescription("Attach a picture or file");
        LinearLayout actions = UiKit.row(host);
        actions.addView(clip);
        actions.addView(add, UiKit.lp(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT, UiKit.dp(host, 8), 0, 0, 0));
        root.addView(ghost.view());
        root.addView(attach.view());
        root.addView(choices, UiKit.wide(host, 6));
        root.addView(note, UiKit.wide(host, 4));
        root.addView(actions, UiKit.wide(host, 6));
        root.addView(UiKit.text(host, "Sent once the agent has been idle for a few seconds: never over a question.", 12, p.muted, false), UiKit.wide(host, 6));
        root.addView(error, UiKit.wide(host, 4));
        text.addTextChangedListener(new TextWatcher() {
            @Override
            public void beforeTextChanged(CharSequence s, int a, int b, int c) {}

            @Override
            public void onTextChanged(CharSequence s, int a, int b, int c) {}

            @Override
            public void afterTextChanged(Editable s) {
                draw();
            }
        });
    }

    View view() {
        return root;
    }

    String draft() {
        return text.getText().toString();
    }

    /** Called while the panel is open; reads the quota windows of the pane at most once a minute. */
    void update(String id, long now) {
        if (!id.equals(paneId)) {
            paneId = id;
            accountAt = 0;
            windows.clear();
            windowKeys.clear();
        }
        draw();
        if (now - accountAt < 60_000) return;
        accountAt = now;
        Bg.run(host, () -> NativeApi.get(host, ComposeSend.path(id, "account")), (body, e) -> {
            if (e != null || !id.equals(paneId)) return;
            windows.clear();
            windowKeys.clear();
            try {
                JSONArray all = new JSONObject(body).optJSONArray("windows");
                for (int i = 0; all != null && i < all.length(); i++) {
                    JSONObject w = all.optJSONObject(i);
                    if (w == null || !(w.opt("resetsAt") instanceof Number) || w.optString("key").isEmpty()) continue;
                    windows.add(new long[] {w.getLong("resetsAt")});
                    windowKeys.add(w.getString("key"));
                }
            } catch (JSONException ignored) {
                // an account without readable windows just offers no reset
            }
            draw();
        });
    }

    /** Puts an edited message back: its words, no pictures (they cannot be fetched back), and its clock time if it had one. */
    void fill(String words, String clock) {
        attach.clear();
        text.setText(words);
        if (clock == null) picked = IDLE;
        else {
            picked = CLOCK;
            hhmm = clock;
        }
        text.requestFocus();
        draw();
    }

    private boolean pictures() {
        return !attach.empty();
    }

    private List<Integer> offered(long now) {
        List<Integer> out = new ArrayList<>();
        for (int i = 0; i < windows.size(); i++) {
            long at = windows.get(i)[0];
            if (at * 1000 > now && PaneQueueTime.resetOfferable(at, pictures(), now)) out.add(i);
        }
        return out;
    }

    private void draw() {
        long now = System.currentTimeMillis();
        List<Integer> offered = offered(now);
        // A reset that is no longer offered (pictures were attached, or it passed) is not a choice any more.
        if (picked.startsWith("reset-")) {
            boolean still = false;
            for (int i : offered) still |= picked.equals("reset-" + windows.get(i)[0]);
            if (!still) picked = IDLE;
        }
        choices.removeAllViews();
        choices.addView(radio("When the agent is idle", IDLE));
        choices.addView(radio("In 30 minutes", IN30));
        choices.addView(radio("In 1 hour", IN60));
        LinearLayout at = UiKit.row(host);
        at.addView(radio("At", CLOCK));
        Button time = UiKit.button(host, p, hhmm, UiKit.PLAIN, v -> pickTime());
        at.addView(time);
        choices.addView(at);
        DateFormat fmt = DateFormat.getTimeInstance(DateFormat.SHORT, Locale.getDefault());
        for (int i : offered) {
            long sec = windows.get(i)[0];
            choices.addView(radio("When the " + windowKeys.get(i) + " quota resets (" + fmt.format(new Date(sec * 1000)) + ", in " + PaneQueueTime.resetLabel(sec, now) + ")", "reset-" + sec));
        }
        boolean hidden = offered.size() < countFuture(now);
        note.setText(pictures() && hidden ? "With pictures a message can wait at most 5 days, so a farther reset is not offered." : "");
        note.setVisibility(note.getText().length() == 0 ? View.GONE : View.VISIBLE);
        add.setEnabled(!busy && !attach.busy() && (!draft().trim().isEmpty() || pictures()));
    }

    private int countFuture(long now) {
        int n = 0;
        for (long[] w : windows) if (w[0] * 1000 > now) n++;
        return n;
    }

    private RadioButton radio(String label, String value) {
        RadioButton r = new RadioButton(host);
        r.setText(label);
        r.setTextColor(p.text);
        r.setChecked(picked.equals(value));
        r.setMinHeight(UiKit.dp(host, 44));
        r.setOnClickListener(v -> {
            picked = value;
            draw();
        });
        return r;
    }

    private void pickTime() {
        int h = Integer.parseInt(hhmm.substring(0, 2));
        int m = Integer.parseInt(hhmm.substring(3));
        new TimePickerDialog(host, (v, hour, min) -> {
            hhmm = String.format(Locale.ROOT, "%02d:%02d", hour, min);
            picked = CLOCK;
            draw();
        }, h, m, true).show();
    }

    private PaneQueueTime.When choice() {
        if (picked.equals(IN30)) return PaneQueueTime.When.in(30);
        if (picked.equals(IN60)) return PaneQueueTime.When.in(60);
        if (picked.equals(CLOCK)) return PaneQueueTime.When.clock(hhmm);
        if (picked.startsWith("reset-")) return PaneQueueTime.When.reset(Long.parseLong(picked.substring(6)));
        return PaneQueueTime.When.IDLE;
    }

    private void add() {
        if (busy || attach.busy() || paneId == null) return;
        PaneQueueTime.At at = PaneQueueTime.whenToAt(choice(), System.currentTimeMillis(), TimeZone.getDefault());
        if (at == null) {
            fail("That time has passed.");
            return;
        }
        List<String> files = attach.paths();
        String body = ComposeSender.queueBody(draft(), files, at.timed ? at.at : null);
        String path = ComposeSend.path(paneId, "queue");
        busy = true;
        fail(null);
        draw();
        Bg.run(host, () -> NativeApi.post(host, path, body), (v, e) -> {
            busy = false;
            if (e == null) {
                text.setText("");
                attach.clear();
                added.run();
            } else fail(ComposeSend.error(e));
            draw();
        });
    }

    private void fail(String message) {
        error.setText(message == null ? "" : message);
        error.setVisibility(message == null ? View.GONE : View.VISIBLE);
    }
}
