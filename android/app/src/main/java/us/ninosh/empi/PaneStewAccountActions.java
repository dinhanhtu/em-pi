package us.ninosh.empi;

import android.app.Activity;
import android.os.Handler;
import android.os.Looper;
import android.view.View;
import android.widget.AdapterView;
import android.widget.ArrayAdapter;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.Spinner;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

/**
 * What can be done to the pane's agent account and context (web/src/ui/PaneAccountActions.tsx): Compact context, pick the Claude
 * account to pin, and ask omp which account it uses. Each types a command into the pane, so each waits for the agent to be idle,
 * and only one is on its way at a time. Nothing shows when the agent offers none of them.
 */
final class PaneStewAccountActions {
    private static final String COMPACT = "compact";
    private static final String PIN = "pin";
    private static final String ASK = "ask";
    private static final String GAVE_UP = "The agent stayed busy for 10 minutes: tap ";

    private final Activity host;
    private final String paneId;
    private final Runnable reload;
    private final LinearLayout root;
    private final PaneStewIdle idle;
    private final Handler later = new Handler(Looper.getMainLooper());
    private Palette p;
    private JSONObject data;
    private String drawn = "";
    private String kind = "";
    private String pinWanted = "";
    private String error = "";

    /** `reload` asks for the account again: after a compact and, later, after a pin. */
    PaneStewAccountActions(Activity host, Palette p, String paneId, Runnable reload) {
        this.host = host;
        this.p = p;
        this.paneId = paneId;
        this.reload = reload;
        idle = new PaneStewIdle(host);
        root = UiKit.column(host);
    }

    View view() {
        return root;
    }

    /** A new account read; the same one again changes nothing, so an open picker is not closed under the finger. */
    void update(JSONObject account) {
        String key = account == null ? "" : account.toString();
        if (key.equals(drawn)) return;
        drawn = key;
        data = account;
        draw();
    }

    void relook(Palette next) {
        p = next;
        draw();
    }

    void release() {
        idle.release();
        later.removeCallbacksAndMessages(null);
    }

    private boolean held(String mine) {
        return idle.running() && !(kind.equals(mine) && idle.waiting());
    }

    private String label(String mine, String idleText, String busyText, String waitText) {
        if (!idle.running() || !kind.equals(mine)) return idleText;
        return idle.waiting() ? waitText : busyText;
    }

    private void draw() {
        root.removeAllViews();
        if (data == null) return;
        JSONArray choices = data.optJSONArray("pinChoices");
        boolean compact = PaneStewLogic.canCompact(data);
        boolean detect = data.optBoolean("canDetect", false);
        long detectedAt = data.optLong("detectedAt", 0);
        root.setVisibility(choices == null && !compact && !detect && error.isEmpty() && detectedAt == 0 ? View.GONE : View.VISIBLE);
        if (choices != null) addPin(choices);
        if (compact) addButton(label(COMPACT, "Compact context", "Compacting\u2026", "Waiting for the agent\u2026 tap to cancel"), COMPACT, this::compact);
        if (detect) addButton(label(ASK, detectedAt > 0 ? "Ask again" : "Ask omp which account", "Asking omp\u2026", "Waiting for omp to finish\u2026 tap to cancel"), ASK,
                () -> typed(ASK, "detect-account", "{}", "omp stayed busy for 10 minutes: tap again when it is idle.", reload));
        if (!error.isEmpty()) root.addView(PaneStewUi.note(host, p, error, true));
        if (detectedAt > 0) root.addView(PaneStewUi.note(host, p, "Asked omp " + PaneOrder.timeAgo(detectedAt, System.currentTimeMillis()) + ": it pinned this account to the session.", false));
    }

    private void addButton(String text, String mine, Runnable tap) {
        Button b = UiKit.button(host, p, text, UiKit.PLAIN, v -> tap.run());
        b.setEnabled(!held(mine));
        b.setAlpha(b.isEnabled() ? 1f : 0.5f);
        PaneStewUi.addWrap(host, root, b, 8);
    }

    private void addPin(JSONArray choices) {
        List<String> values = new ArrayList<>();
        List<String> names = new ArrayList<>();
        values.add("");
        names.add("choose an account");
        for (int i = 0; i < choices.length(); i++) {
            JSONObject c = choices.optJSONObject(i);
            if (c == null) continue;
            values.add(c.optString("value"));
            names.add(c.optString("label") + PaneStewLogic.pinLeft(c.optJSONArray("windows")));
        }
        root.addView(UiKit.text(host, "Claude account for this pane", 13, p.muted, true), UiKit.wide(host, 8));
        Spinner pick = new Spinner(host);
        pick.setContentDescription("Claude account for this pane");
        pick.setAdapter(new ArrayAdapter<>(host, android.R.layout.simple_spinner_dropdown_item, names));
        pick.setSelection(Math.max(0, values.indexOf(pinWanted)), false);
        pick.setEnabled(!idle.running());
        Button use = UiKit.button(host, p, label(PIN, "Use this account", "Pinning\u2026", "Waiting for the agent\u2026 tap to cancel"), UiKit.PLAIN, v -> typed(PIN, "pin-account",
                "{\"account\":" + JSONObject.quote(pinWanted) + "}", GAVE_UP + "Use this account again when it is idle.", this::pinned));
        Runnable ready = () -> {
            use.setEnabled(!held(PIN) && !pinWanted.isEmpty());
            use.setAlpha(use.isEnabled() ? 1f : 0.5f);
        };
        ready.run();
        pick.setOnItemSelectedListener(new AdapterView.OnItemSelectedListener() {
            @Override
            public void onItemSelected(AdapterView<?> parent, View v, int position, long id) {
                pinWanted = values.get(position);
                ready.run();
            }

            @Override
            public void onNothingSelected(AdapterView<?> parent) {}
        });
        root.addView(pick, UiKit.wide(host, 4));
        PaneStewUi.addWrap(host, root, use, 8);
    }

    /** omp publishes its account on a 10 s poll, so it is read again after one and after two. */
    private void pinned() {
        later.postDelayed(reload, 2000);
        later.postDelayed(reload, 12000);
    }

    private void compact() {
        AskConfirm.show(host, p, "Compact this agent's context? It summarises the conversation to free space, and is busy while it does.", "Yes", yes -> {
            if (yes) typed(COMPACT, "compact", "{}", GAVE_UP + "Compact context again when it is idle.", reload);
        });
    }

    /** Types one command into the pane, waiting out a busy agent; a second tap on its button while waiting cancels. */
    private void typed(String mine, String leaf, String body, String gaveUp, Runnable done) {
        if (idle.running()) {
            if (kind.equals(mine) && idle.waiting()) idle.cancel();
            return;
        }
        kind = mine;
        error = "";
        idle.start(() -> NativeApi.post(host, PaneHeadHttp.path(paneId, leaf), body), this::draw, (end, e) -> {
            if (PaneStewIdle.DONE.equals(end)) done.run();
            else if (PaneStewIdle.GAVE_UP.equals(end)) error = gaveUp;
            else if (e != null) error = e.getMessage();
            draw();
        });
        draw();
    }
}
