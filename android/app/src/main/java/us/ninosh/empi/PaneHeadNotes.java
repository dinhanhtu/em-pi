package us.ninosh.empi;

import android.app.Activity;
import android.text.TextUtils;
import android.view.View;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.json.JSONObject;

/**
 * Under a card's title: the agent's session title (its current task, one line), the countdown to Autopilot
 * answering for you, and what Autopilot last did (web PaneList.tsx, autopilotNote.ts, AutopilotCountdown.tsx).
 */
final class PaneHeadNotes implements PaneSection {
    private final Palette p;
    private final LinearLayout root;
    private final TextView title;
    private final TextView countdown;
    private final TextView note;
    private long ms = -1;
    private long base;
    private boolean ticking;

    PaneHeadNotes(Activity host, Palette p) {
        this.p = p;
        root = UiKit.column(host);
        title = UiKit.text(host, "", 13, p.muted, false);
        title.setSingleLine();
        title.setEllipsize(TextUtils.TruncateAt.END);
        countdown = UiKit.text(host, "", 13, p.warn, true);
        note = UiKit.text(host, "", 13, p.muted, false);
        root.addView(title);
        root.addView(countdown);
        root.addView(note);
    }

    @Override
    public View view() {
        return root;
    }

    @Override
    public void update(PaneInfo pane, long now) {
        boolean titled = pane.sessionTitle != null && !pane.sessionTitle.isEmpty();
        title.setText(titled ? pane.sessionTitle : "");
        title.setVisibility(titled ? View.VISIBLE : View.GONE);
        // The server's figure ages on the way here, so the local clock counts from each reading.
        long next = pane.raw.isNull("autopilotIn") ? -1 : pane.raw.optLong("autopilotIn", -1);
        if (next != ms) base = System.currentTimeMillis();
        ms = next;
        JSONObject a = pane.raw.optJSONObject("autopilot");
        String said = a == null ? "" : noteText(a, now);
        note.setText(said);
        note.setVisibility(said.isEmpty() ? View.GONE : View.VISIBLE);
        note.setTextColor("answered".equals(a == null ? "" : a.optString("action")) ? p.accentText : p.muted);
        tick();
    }

    private void tick() {
        countdown.setVisibility(ms >= 0 ? View.VISIBLE : View.GONE);
        if (ms < 0) return;
        countdown.setText(waitText(secondsLeft(ms, System.currentTimeMillis() - base)));
        if (ticking) return;
        ticking = true;
        countdown.postDelayed(() -> {
            ticking = false;
            tick();
        }, 1000);
    }

    static long secondsLeft(long ms, long elapsed) {
        return (long) Math.ceil(Math.max(0, ms - elapsed) / 1000.0);
    }

    static String waitText(long seconds) {
        if (seconds <= 0) return "Autopilot is looking at it";
        return "Autopilot answers in " + seconds / 60 + ":" + (seconds % 60 < 10 ? "0" : "") + seconds % 60 + " unless you do";
    }

    /** "Autopilot answered: yes · 2m ago"; the action is answered, left, or anything else once the pane stopped waiting. */
    static String noteText(JSONObject a, long now) {
        String action = a.optString("action", "");
        String what;
        if ("answered".equals(action)) what = "Autopilot answered: " + (a.isNull("answer") ? "" : a.optString("answer", ""));
        else if ("left".equals(action)) what = "Autopilot left it for you: " + (a.isNull("why") ? "" : a.optString("why", ""));
        else what = "Autopilot: no longer waiting for you";
        return what + " \u00b7 " + PaneOrder.timeAgo(a.optLong("at", 0), now);
    }
}
