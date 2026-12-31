package us.ninosh.empi;

import android.app.Activity;
import android.app.AlertDialog;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.json.JSONException;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/** Every notification of the last week, newest first, including those a snooze or pane mute held back; a tap opens what it was about (web Alerts.tsx). */
final class AlertsScreen extends PollingScreen {
    private static final long PERIOD_MS = 15000;
    private static final int SEARCH_FROM = 4;
    private static final String HELD_ONLY = "alerts-held-only";

    interface Hooks {
        void back();

        void openPane(String id);

        /** "stats", "inbox" or "monitor". */
        void openView(String view);
    }

    private final Hooks hooks;
    private List<AlertsLogic.Alert> alerts;
    private String raw = "";
    private String query = "";
    private String drawn = "";
    private boolean heldOnly;
    private boolean polled;
    private Button clear;
    private Button more;
    private boolean moreOpen;
    private SearchBox find;
    private TextView count;
    private TextView error;
    private final PaneListChips.Row chips;
    private LinearLayout results;

    AlertsScreen(Activity host, Palette p, Hooks hooks) {
        super(host, p, PERIOD_MS);
        this.hooks = hooks;
        heldOnly = PaneListPrefs.flag(host, HELD_ONLY, false);
        chips = new PaneListChips.Row(host);
        build();
    }

    @Override
    int badge() {
        return 0;
    }

    @Override
    protected void header() {
        LinearLayout bar = UiKit.row(host);
        Button back = UiKit.button(host, p, "\u2039 Back", UiKit.PLAIN, v -> hooks.back());
        back.setContentDescription("Back to the panes");
        bar.addView(back);
        LinearLayout.LayoutParams title = UiKit.lp(0, -2, UiKit.dp(host, 12), 0, 0, 0);
        title.weight = 1;
        bar.addView(UiKit.text(host, "Recent alerts", 18, p.text, true), title);
        bar.addView(UiKit.button(host, p, "Snooze", UiKit.PLAIN, v -> ChromeMenus.snooze(host, v)));
        // Clear folds behind one chip, as on the Console; both stay hidden while there is nothing to clear
        more = UiKit.button(host, p, moreOpen ? "More \u25b4" : "More \u25be", UiKit.PLAIN, null);
        more.setVisibility(View.GONE);
        clear = UiKit.button(host, p, "Clear", UiKit.PLAIN, v -> confirmClear());
        clear.setVisibility(View.GONE);
        more.setOnClickListener(v -> {
            moreOpen = !moreOpen;
            more.setText(moreOpen ? "More \u25b4" : "More \u25be");
            clear.setVisibility(moreOpen ? View.VISIBLE : View.GONE);
        });
        bar.addView(more);
        column.addView(bar, UiKit.wide(host, 0));
        column.addView(clear, UiKit.wide(host, 6));
        error = UiKit.text(host, "", 13, p.bad, false);
        error.setVisibility(View.GONE);
        column.addView(error, UiKit.wide(host, 6));
        find = new SearchBox(host, p, "Search recent alerts", "search-recent.alerts", query, () -> {
            List<String> names = new ArrayList<>();
            if (alerts != null) for (AlertsLogic.Alert a : alerts) names.add(a.title);
            return names;
        }, text -> {
            query = text;
            render();
        }).checked();
        column.addView(find.view(), UiKit.wide(host, 8));
        count = UiKit.text(host, "", 12, p.muted, false);
        column.addView(count, UiKit.wide(host, 4));
        column.addView(chips.view, UiKit.wide(host, 6));
        results = UiKit.column(host);
        column.addView(results, UiKit.wide(host, 4));
        drawn = "";
    }

    private void confirmClear() {
        new AlertDialog.Builder(host).setMessage("Clear the list of recent alerts?")
            .setPositiveButton("Clear", (d, w) -> Bg.run(host, () -> NativeApi.post(host, "/api/alerts/clear", "{}"), (v, e) -> {
                error.setVisibility(e == null ? View.GONE : View.VISIBLE);
                if (e != null) error.setText(e.getMessage());
                raw = "";
                refresh();
            }))
            .setNegativeButton("Keep them", null).show();
    }

    @Override
    protected void fetch() {
        Bg.run(host, () -> NativeApi.get(host, "/api/alerts"), (body, e) -> {
            if (body != null) AlertsBadge.markSeen(host, System.currentTimeMillis());
            if (body != null && !body.equals(raw)) {
                try {
                    alerts = AlertsLogic.parse(body);
                    raw = body;
                    polled = true;
                    render();
                } catch (JSONException bad) {
                    finished(new NativeApi.Refusal("The server's answer was not understood.", 0));
                    return;
                }
            }
            finished(e);
        });
    }

    private void filters(boolean showChips, int total, int unsent) {
        chips.view.setVisibility(showChips ? View.VISIBLE : View.GONE);
        if (!showChips) {
            chips.stale("none");
            return;
        }
        if (!chips.stale(total + "|" + unsent + "|" + heldOnly + "|" + !query.trim().isEmpty())) return;
        if (unsent > 0 || heldOnly) {
            chips.add(PaneListChips.chip(host, p, "All \u00b7 " + total, !heldOnly, v -> setHeld(false)));
            chips.add(PaneListChips.chip(host, p, "Held \u00b7 " + unsent, heldOnly, v -> setHeld(true)));
        }
        if (heldOnly || !query.trim().isEmpty()) chips.add(PaneListChips.chip(host, p, "Clear filters", false, v -> {
            find.setText("");
            setHeld(false);
        }));
    }

    private void setHeld(boolean on) {
        heldOnly = on;
        PaneListPrefs.setFlag(host, HELD_ONLY, on);
        render();
    }

    @Override
    protected void render() {
        boolean fromPoll = polled;
        polled = false;
        long now = System.currentTimeMillis();
        List<AlertsLogic.Alert> all = alerts == null ? new ArrayList<>() : alerts;
        int unsent = AlertsLogic.unsent(all);
        boolean filtering = !query.trim().isEmpty();
        List<AlertsLogic.Alert> shown = AlertsLogic.filter(all, heldOnly, query);
        more.setVisibility(all.isEmpty() ? View.GONE : View.VISIBLE);
        clear.setVisibility(all.isEmpty() || !moreOpen ? View.GONE : View.VISIBLE);
        find.view().setVisibility(all.size() >= SEARCH_FROM || filtering ? View.VISIBLE : View.GONE);
        find.count(shown.size());
        count.setVisibility(filtering ? View.VISIBLE : View.GONE);
        count.setText(shown.size() + "/" + (heldOnly ? unsent : all.size()));
        filters(unsent > 0 || heldOnly || filtering, all.size(), unsent);
        String key = raw + "|" + query + "|" + heldOnly + "|" + now / 60000;
        // a poll must not rebuild the page under a keyboard that is open
        if (key.equals(drawn) || fromPoll && host.getCurrentFocus() instanceof EditText) return;
        drawn = key;
        results.removeAllViews();
        if (alerts == null) {
            results.addView(PaneTxFoot.note(host, "Loading alerts\u2026", p.muted));
        } else if (all.isEmpty()) {
            results.addView(PaneTxFoot.note(host, "No alerts in the last week.", p.muted));
        } else if (shown.isEmpty()) {
            results.addView(PaneTxFoot.note(host, filtering ? "No matching alerts." : "No held alerts.", p.muted));
        }
        Map<String, String> days = AlertsLogic.dayHeadings(shown, now);
        for (AlertsLogic.Alert a : shown) {
            if (days.containsKey(a.id)) results.addView(UiKit.text(host, days.get(a.id), 13, p.muted, true), UiKit.wide(host, 12));
            results.addView(row(a, now), UiKit.wide(host, 6));
        }
    }

    /** The colour of an alert's kind: amber when it needs you, green when finished, red for a budget or quota that ran out. */
    private int hue(String kind) {
        if (kind == null) return p.muted;
        switch (kind) {
            case "needs": return p.amber;
            case "finish": return p.ok;
            case "budget":
            case "quota": return p.bad;
            case "stalled": return p.warn;
            case "gate": return p.teal;
            case "digest": return p.blue;
            default: return p.muted;
        }
    }

    private View row(AlertsLogic.Alert a, long now) {
        String route = AlertsLogic.route(a);
        LinearLayout card = UiKit.column(host);
        card.setBackground(UiKit.glow(host, p, hue(a.kind), 0.14f, 16));
        int pad = UiKit.dp(host, 12);
        card.setPadding(pad, pad - UiKit.dp(host, 2), pad, pad - UiKit.dp(host, 2));
        card.setMinimumHeight(UiKit.dp(host, 48));
        card.setGravity(Gravity.CENTER_VERTICAL);
        card.setAlpha(a.unsent() ? 0.7f : 1f);
        card.addView(UiKit.text(host, AlertsLogic.sub(a, now), 12, p.muted, false));
        card.addView(UiKit.text(host, a.body.isEmpty() ? a.title : a.title + " \u00b7 " + a.body, 14, p.text, false), UiKit.wide(host, 2));
        if (route != null) {
            card.setClickable(true);
            card.setContentDescription("Open " + a.title);
            card.setOnClickListener(v -> {
                if (route.startsWith("pane:")) hooks.openPane(route.substring(5));
                else hooks.openView(route);
            });
        }
        return card;
    }
}
