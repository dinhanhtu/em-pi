package us.ninosh.empi;

import android.app.Activity;
import android.net.Uri;
import android.text.Editable;
import android.text.TextWatcher;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONException;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/** Every pinned message of every session (web AllPins.tsx): search, one project at a time, tap one to read its session at it, Unpin to let it go. */
final class PinsScreen extends PollingScreen {
    private static final long PERIOD_MS = 5000;
    /** The search field is only worth its room once there are this many. */
    private static final int SEARCHABLE = 4;

    interface Opener {
        void open(String session, String hit, long at);
    }

    private final Runnable onBack;
    private final Opener opener;
    private List<PaneTxPin> pins = new ArrayList<>();
    private String raw = "";
    private boolean loaded;
    /** The search and the project stay for as long as the screen does, so reading one pin and coming back does not lose them. */
    private String query = "";
    private String project = "";
    private boolean choosing;
    private String drawn = "";
    private EditText find;
    private TextView count;
    private PaneListChips.Row chips;
    private LinearLayout results;

    PinsScreen(Activity host, Palette p, Runnable onBack, Opener opener) {
        super(host, p, PERIOD_MS);
        this.onBack = onBack;
        this.opener = opener;
        build();
    }

    @Override
    int badge() {
        return 0;
    }

    @Override
    protected void header() {
        LinearLayout bar = UiKit.row(host);
        Button back = UiKit.button(host, p, "\u2039 Back", UiKit.PLAIN, v -> onBack.run());
        back.setContentDescription("Back to the panes");
        bar.addView(back);
        bar.addView(UiKit.text(host, "Pinned", 18, p.text, true), UiKit.lp(-2, -2, UiKit.dp(host, 12), 0, 0, 0));
        column.addView(bar, UiKit.wide(host, 0));
        find = UiKit.field(host, p, "Search pinned messages", false);
        find.setContentDescription("Search pinned messages");
        find.setSingleLine(true);
        find.setText(query);
        find.addTextChangedListener(new TextWatcher() {
            @Override public void beforeTextChanged(CharSequence s, int a, int b, int c) { }
            @Override public void onTextChanged(CharSequence s, int a, int b, int c) { }

            @Override
            public void afterTextChanged(Editable s) {
                query = s.toString();
                render();
            }
        });
        column.addView(find, UiKit.wide(host, 10));
        count = UiKit.text(host, "", 12, p.muted, false);
        column.addView(count, UiKit.wide(host, 4));
        chips = new PaneListChips.Row(host);
        column.addView(chips.view, UiKit.wide(host, 8));
        results = UiKit.column(host);
        column.addView(results, UiKit.wide(host, 8));
        drawn = "";
    }

    @Override
    protected void fetch() {
        Bg.run(host, () -> NativeApi.get(host, "/api/pins?all=1"), (body, e) -> {
            if (body != null && !body.equals(raw)) {
                try {
                    pins = PaneTxPin.parse(body);
                    raw = body;
                    loaded = true;
                    render();
                } catch (JSONException bad) {
                    finished(new NativeApi.Refusal("The server's answer was not understood.", 0));
                    return;
                }
            }
            finished(e);
        });
    }

    @Override
    protected void render() {
        Map<String, Integer> projects = PaneTxPin.projects(pins);
        // a project whose last pin was let go no longer filters anything
        if (!project.isEmpty() && !projects.containsKey(project)) project = "";
        boolean typed = !query.trim().isEmpty();
        find.setVisibility(pins.size() >= SEARCHABLE || !query.isEmpty() ? View.VISIBLE : View.GONE);
        List<PaneTxPin> shown = PaneTxPin.filter(pins, query, project);
        count.setVisibility(typed ? View.VISIBLE : View.GONE);
        count.setText(shown.size() + "/" + (project.isEmpty() ? pins.size() : projects.get(project)));
        chipRow(projects, typed);
        String key = raw + "|" + query + "|" + project;
        if (key.equals(drawn)) return;
        drawn = key;
        results.removeAllViews();
        if (!loaded) {
            results.addView(PaneTxFoot.note(host, "Loading\u2026", p.muted));
        } else if (pins.isEmpty()) {
            results.addView(PaneTxFoot.note(host, "Nothing pinned yet. Tap Pin under a message in a transcript.", p.muted));
        } else if (shown.isEmpty()) {
            results.addView(PaneTxFoot.note(host, "No pinned message matches.", p.muted));
        }
        for (PaneTxPin pin : shown) results.addView(card(pin), UiKit.wide(host, 8));
    }

    /** Shut it is one chip naming the project; a tap lists the choices, and picking one shuts it. */
    private void chipRow(Map<String, Integer> projects, boolean typed) {
        boolean filtered = typed || !project.isEmpty();
        boolean show = projects.size() >= 2 || filtered;
        chips.view.setVisibility(show ? View.VISIBLE : View.GONE);
        if (!show || !chips.stale(choosing + "|" + filtered + "|" + project + "|" + pins.size() + "|" + projects)) return;
        if (!choosing) {
            String label = project.isEmpty() ? "All \u00b7 " + pins.size() : project + " \u00b7 " + projects.get(project);
            chips.add(PaneListChips.chip(host, p, label + " \u25be", filtered, v -> {
                choosing = true;
                render();
            }));
            return;
        }
        if (projects.size() >= 2) {
            chips.add(PaneListChips.chip(host, p, "All \u00b7 " + pins.size(), project.isEmpty(), v -> pick("")));
            for (Map.Entry<String, Integer> e : projects.entrySet())
                chips.add(PaneListChips.chip(host, p, e.getKey() + " \u00b7 " + e.getValue(), e.getKey().equals(project), v -> pick(e.getKey())));
        }
        if (filtered) chips.add(PaneListChips.chip(host, p, "Clear filters", false, v -> {
            project = "";
            choosing = false;
            find.setText("");
            render();
        }));
        chips.add(PaneListChips.chip(host, p, "\u00d7", false, v -> {
            choosing = false;
            render();
        }));
    }

    private void pick(String next) {
        project = next;
        choosing = false;
        render();
    }

    private View card(PaneTxPin pin) {
        LinearLayout item = UiKit.column(host);
        LinearLayout c = UiKit.column(host);
        c.setBackground(UiKit.shape(host, p.surface, p.border, 1, 12));
        c.setPadding(UiKit.dp(host, 12), UiKit.dp(host, 10), UiKit.dp(host, 12), UiKit.dp(host, 10));
        c.setMinimumHeight(UiKit.dp(host, 44));
        c.setOnClickListener(v -> opener.open(pin.session, pin.id, pin.at));
        c.addView(UiKit.text(host, pin.line(), 12, p.muted, false));
        TextView snippet = UiKit.text(host, pin.text(), 14, p.text, false);
        snippet.setMaxLines(4);
        c.addView(snippet);
        item.addView(c);
        Button unpin = UiKit.button(host, p, "Unpin", UiKit.PLAIN, v -> unpin(pin));
        unpin.setContentDescription("Unpin this message");
        item.addView(unpin, UiKit.lp(-2, -2, 0, 0, 0, 0));
        item.setGravity(Gravity.START);
        return item;
    }

    private void unpin(PaneTxPin pin) {
        pins.remove(pin);
        raw = "";
        render();
        Bg.run(host, () -> NativeApi.delete(host, "/api/pins?session=" + Uri.encode(pin.session) + "&id=" + Uri.encode(pin.id)), (done, e) -> {
            if (e != null) Toast.makeText(host, "Could not unpin: " + e.getMessage(), Toast.LENGTH_LONG).show();
            refresh();
        });
    }
}
