package us.ninosh.empi;

import android.app.Activity;
import android.content.res.ColorStateList;
import android.view.View;
import android.widget.CheckBox;
import android.widget.LinearLayout;

import org.json.JSONException;

import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.time.format.FormatStyle;
import java.util.ArrayList;
import java.util.List;

/**
 * The Inbox's Autopilot card (web AutopilotCard.tsx): turn it on for a while, choose what it answers and which routines and
 * projects it leaves to you, and read what it did. Closed while it is off, until the person opens it once; then the last choice stays.
 */
final class AutopilotView {
    private static final String OPEN_KEY = "em-pi.inbox.autopilot-open";
    private static final long STATE_MS = 10_000;
    private static final long LISTS_MS = 30_000;
    private final Activity host;
    private final Palette p;
    private final LinearLayout root;
    private AutopilotState state;
    private String seen = "";
    private long stateAt;
    private long listsAt;
    private List<String> routineNames = new ArrayList<>();
    private List<String> paneProjects = new ArrayList<>();
    private boolean showAll;
    private boolean busy;
    private String error = "";

    AutopilotView(Activity host, Palette p) {
        this.host = host;
        this.p = p;
        root = UiKit.column(host);
        root.setVisibility(View.GONE);
    }

    View view() {
        return root;
    }

    /** Called with every Inbox poll; the settings are read every 10 s, the routine and project lists every 30 s and only while the card is open. */
    void fetch() {
        long now = System.currentTimeMillis();
        if (now - stateAt >= STATE_MS) {
            stateAt = now;
            Bg.run(host, () -> NativeApi.get(host, "/api/autopilot"), (json, e) -> accept(json));
        }
        if (state != null && isOpen() && now - listsAt >= LISTS_MS) {
            listsAt = now;
            Bg.run(host, () -> NativeApi.get(host, "/api/routines"), (json, e) -> {
                if (json == null) return;
                try {
                    routineNames = AutopilotState.routineNames(json);
                    render();
                } catch (JSONException bad) {
                    // keeps the last list
                }
            });
            Bg.run(host, () -> PaneInfo.parse(NativeApi.get(host, "/api/panes")), (panes, e) -> {
                if (panes == null) return;
                paneProjects = AutopilotState.projectNames(panes);
                render();
            });
        }
    }

    private void accept(String json) {
        if (json == null || json.equals(seen)) return;
        try {
            state = AutopilotState.parse(json);
        } catch (JSONException bad) {
            return;
        }
        seen = json;
        render();
    }

    private boolean isOpen() {
        String asked = PaneListPrefs.text(host, OPEN_KEY, "");
        return asked.isEmpty() ? state != null && state.active : asked.equals("1");
    }

    private void change(String body) {
        if (busy) return;
        busy = true;
        error = "";
        render();
        Bg.run(host, () -> NativeApi.post(host, "/api/autopilot", body), (json, e) -> {
            busy = false;
            if (e != null) {
                error = e.getMessage() == null ? "Could not reach the dashboard" : e.getMessage();
                render();
                return;
            }
            seen = "";
            accept(json);
        });
    }

    private void render() {
        root.removeAllViews();
        if (state == null) return;
        root.setVisibility(View.VISIBLE);
        boolean open = isOpen();
        Card card = new Card(host);
        card.style(p, state.active ? p.accent : p.muted, state.active ? 0.12f : 0f, false);
        LinearLayout b = card.body;
        LinearLayout head = UiKit.row(host);
        LinearLayout text = UiKit.column(host);
        text.addView(UiKit.text(host, state.title(DateTimeFormatter.ofLocalizedTime(FormatStyle.SHORT), ZoneId.systemDefault()), 15, p.text, true));
        if (!open && !state.active) text.addView(UiKit.text(host, state.hint(), 13, p.muted, false));
        head.addView(text, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));
        head.addView(UiKit.text(host, open ? "\u25b4" : "\u25be", 16, p.muted, true));
        head.setOnClickListener(v -> {
            PaneListPrefs.setText(host, OPEN_KEY, open ? "0" : "1");
            listsAt = 0;
            render();
            fetch();
        });
        head.setContentDescription("Autopilot, " + (open ? "open" : "closed"));
        b.addView(head);
        if (open) details(b);
        root.addView(card, UiKit.wide(host, 10));
    }

    private void details(LinearLayout b) {
        b.addView(UiKit.text(host, AutopilotState.EXPLAIN, 12, p.muted, false), UiKit.wide(host, 8));
        LinearLayout presets = UiKit.row(host);
        for (int i : state.presets(System.currentTimeMillis())) {
            int minutes = AutopilotState.FOR_MINUTES[i];
            addButton(presets, (state.active ? "Extend to " : "On for ") + AutopilotState.FOR_LABELS[i], UiKit.PLAIN, () -> change(body("minutes", minutes)));
        }
        b.addView(presets, UiKit.wide(host, 8));
        if (state.active) {
            LinearLayout off = UiKit.row(host);
            addButton(off, "Turn off", UiKit.DANGER, () -> change(body("minutes", 0)));
            b.addView(off, UiKit.wide(host, 6));
        }
        b.addView(UiKit.text(host, "Answer after nobody has for (minutes):", 13, p.text, false), UiKit.wide(host, 10));
        LinearLayout waits = UiKit.row(host);
        for (int w : AutopilotState.WAITS) {
            addButton(waits, AutopilotState.waitLabel(w), w == state.wait ? UiKit.PRIMARY : UiKit.PLAIN, () -> change(body("wait", w)));
        }
        b.addView(waits, UiKit.wide(host, 6));
        b.addView(box("Approve commit and push", state.commit, on -> change(body("commit", on))), UiKit.wide(host, 6));
        b.addView(box("Take the recommended option, and answer \"do the best\" where typing is needed", state.choices, on -> change(body("choices", on))), UiKit.wide(host, 2));
        skipGroup(b, "Leave these routines' questions to you:", state.choices(routineNames, false), 0);
        skipGroup(b, "Leave these projects' panes to you:", state.choices(paneProjects, true), AutopilotState.PROJECT.length());
        if (!error.isEmpty()) b.addView(UiKit.text(host, error, 13, p.bad, false), UiKit.wide(host, 8));
        AutopilotLog.add(host, p, b, state, showAll, () -> {
            showAll = !showAll;
            render();
        });
    }

    private void skipGroup(LinearLayout b, String label, List<String> names, int strip) {
        if (names.isEmpty()) return;
        b.addView(UiKit.text(host, label, 12, p.muted, false), UiKit.wide(host, 8));
        for (String n : names) {
            b.addView(box(n.substring(strip), state.skip.contains(n), on -> {
                change(state.skipBody(n, on));
            }), UiKit.wide(host, 0));
        }
    }

    private interface Toggle {
        void set(boolean on);
    }

    private View box(String label, boolean on, Toggle t) {
        CheckBox c = new CheckBox(host);
        c.setText(label);
        c.setTextSize(14);
        c.setTextColor(p.text);
        c.setButtonTintList(ColorStateList.valueOf(p.accent));
        c.setChecked(on);
        c.setEnabled(!busy);
        c.setOnClickListener(v -> t.set(c.isChecked()));
        return c;
    }

    private void addButton(LinearLayout row, String label, int style, Runnable go) {
        View v = UiKit.button(host, p, label, style, x -> go.run());
        v.setEnabled(!busy);
        row.addView(v, UiKit.lp(0, LinearLayout.LayoutParams.WRAP_CONTENT, 0, 0, UiKit.dp(host, 6), 0));
        ((LinearLayout.LayoutParams) v.getLayoutParams()).weight = 1f;
    }

    private static String body(String key, Object value) {
        return AutopilotState.body(key, value);
    }
}
