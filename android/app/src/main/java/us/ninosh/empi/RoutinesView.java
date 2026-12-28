package us.ninosh.empi;

import android.app.Activity;
import android.net.Uri;
import android.view.View;
import android.widget.LinearLayout;

import java.time.ZoneId;
import java.util.HashMap;
import java.util.Map;
import java.util.function.Predicate;

/**
 * The "Routines" section of the Inbox: each routine's last run, what it is doing now and its schedule, with Run now, Retry,
 * Stop run, Pause and Resume (web RoutineRuns.tsx). Run and Stop ask twice: a routine can post to Jira or send mail.
 */
final class RoutinesView {
    private static final long ASK_MS = 4_000;
    private static final long LOOK_AGAIN_MS = 2_500;

    private final Activity host;
    private final Palette p;
    private final Predicate<String> shows;
    private final RoutineGo go;
    private final LinearLayout root;
    private RoutineCards cards = new RoutineCards();
    private String seen = "";
    private String drawn = "";
    private int seq;
    private final Map<String, String> asking = new HashMap<>();
    private final Map<String, String> errors = new HashMap<>();
    private final Map<String, Boolean> more = new HashMap<>();
    private final Map<String, String[]> stopped = new HashMap<>();
    private final RoutineSpend spend = new RoutineSpend();
    private final RoutineEdits edits;
    private String busy = "";

    RoutinesView(Activity host, Palette p, Predicate<String> shows, RoutineGo go) {
        this.host = host;
        this.p = p;
        this.shows = shows;
        this.go = go;
        root = UiKit.column(host);
        root.setVisibility(View.GONE);
        edits = new RoutineEdits(host, p, this::redraw, () -> {
            seen = "";
            fetch();
        });
    }

    View view() {
        return root;
    }

    void fetch() {
        Bg.run(host, () -> NativeApi.get(host, "/api/routines"), (json, e) -> accept(json));
    }

    /** The screen reads /api/routines for its project filter too, and hands the same answer here. */
    void accept(String json) {
        spend.refresh(host, this::redraw);
        if (json == null || json.equals(seen)) return;
        try {
            cards = RoutineCards.parse(json, System.currentTimeMillis(), ZoneId.systemDefault());
        } catch (org.json.JSONException bad) {
            return;
        }
        seen = json;
        seq++;
        render();
    }

    /** Drawn again only when the routines, the project pick or a button's state changed, so a poll never swallows a tap. */
    void render() {
        StringBuilder sig = new StringBuilder().append(seq).append('|').append(busy);
        for (RoutineCards.Card c : cards.cards) if (shows.test(c.name)) sig.append(c.name).append(',');
        sig.append(cards.bad.size());
        if (sig.toString().equals(drawn)) return;
        drawn = sig.toString();
        root.removeAllViews();
        root.addView(UiKit.text(host, "Routines", 13, p.muted, true), UiKit.wide(host, 6));
        for (String[] f : cards.badFiles) edits.bad(root, f[0], f[1]);
        for (RoutineCards.Card c : cards.cards) if (shows.test(c.name)) root.addView(card(c), UiKit.wide(host, 10));
        edits.tail(root);
        root.setVisibility(View.VISIBLE);
    }

    private void redraw() {
        seq++;
        render();
    }

    private View card(RoutineCards.Card c) {
        Card card = new Card(host);
        card.style(p, c.tone.equals("failed") ? p.bad : c.tone.equals("attention") ? p.amber : p.muted, c.tone.isEmpty() ? 0f : 0.12f, !c.tone.isEmpty());
        LinearLayout b = card.body;
        b.addView(UiKit.text(host, c.name, 16, p.text, true));
        line(b, c.sub, p.muted);
        if (c.resultText != null) line(b, c.resultLabel + c.resultText, c.resultBad ? p.bad : p.muted);
        RoutineNotes.add(host, p, b, c, stopped.get(c.name));
        OutputText.add(host, p, b, c.failure);
        RoutineAgentSwitch.add(host, p, b, c, this::fetch);
        RoutineFold.add(host, p, b, c, false, go, this::redraw);
        line(b, c.description, p.muted);
        if (c.folder != null) line(b, "Project: " + InboxScope.projectName(c.folder) + " \u00b7 " + c.folder, p.muted);
        if (c.hasRun) line(b, c.schedule, p.muted);
        line(b, spend.line(c.name), p.muted);
        line(b, c.loop, p.muted);
        line(b, c.paused ? c.hold : c.next, p.muted);
        line(b, c.waiting, p.muted);
        RoutineOptionsFold.add(host, p, b, c, this::redraw);
        RoutineFold.add(host, p, b, c, true, go, this::redraw);
        if (c.gone) line(b, RoutineNotes.GONE, p.muted);
        RoutineHistoryFold.add(host, p, b, c, go, this::redraw);
        line(b, errors.get(c.name), p.bad);
        actions(b, c);
        edits.editor(b, c.name);
        return card;
    }

    private void line(LinearLayout b, String text, int color) {
        RoutineNotes.line(host, b, text, color);
    }

    private void actions(LinearLayout b, RoutineCards.Card c) {
        LinearLayout bar = UiKit.row(host);
        String ask = asking.get(c.name);
        if (c.canStop) add(bar, "stop".equals(ask) ? "Stop it?" : "Stop run", UiKit.DANGER, v -> confirm(c.name, "stop", null));
        if (c.canRetry) add(bar, "Retry", UiKit.PLAIN, v -> send(c.name, "retry", null));
        if (c.canRun) add(bar, "run".equals(ask) ? "Run it?" : "Run now", UiKit.PLAIN, v -> confirm(c.name, "run", null));
        if (c.paused) add(bar, "Resume", UiKit.PLAIN, v -> send(c.name, "resume", null));
        if (c.streak != null) add(bar, "Pause 1 week", UiKit.PLAIN, v -> send(c.name, "pause", "7d"));
        if (c.gone && !c.canStop) add(bar, "clear".equals(ask) ? "Clear it?" : "Clear history", UiKit.DANGER, v -> confirm(c.name, "clear", null));
        boolean open = Boolean.TRUE.equals(more.get(c.name));
        boolean editable = c.file != null && !edits.editing(c.name);
        if (!open && !c.gone && (editable || !c.paused)) add(bar, "More \u25be", UiKit.PLAIN, v -> { more.put(c.name, true); redraw(); });
        if (open) {
            Runnable retry = c.canRetry ? () -> send(c.name, "retry", null) : null;
            String fix = RoutineEditText.fixRequest(c.failure, c.runJson);
            if (editable) add(bar, "Edit", UiKit.PLAIN, v -> { more.put(c.name, false); edits.open(c.name, c.file, null, retry); });
            if (editable && fix != null) add(bar, "Fix with words", UiKit.PLAIN, v -> { more.put(c.name, false); edits.open(c.name, c.file, fix, retry); });
            if (!c.paused) add(bar, "Pause 1 day", UiKit.PLAIN, v -> { more.put(c.name, false); send(c.name, "pause", "1d"); });
            if (!c.paused) add(bar, "Pause 1 week", UiKit.PLAIN, v -> { more.put(c.name, false); send(c.name, "pause", "7d"); });
            add(bar, "\u00d7", UiKit.PLAIN, v -> { more.put(c.name, false); redraw(); });
        }
        if (bar.getChildCount() > 0) b.addView(bar, UiKit.wide(host, 8));
    }

    private void add(LinearLayout bar, String label, int style, View.OnClickListener l) {
        View v = UiKit.button(host, p, label, style, l);
        v.setEnabled(busy.isEmpty());
        bar.addView(v, UiKit.lp(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT, 0, 0, UiKit.dp(host, 8), 0));
    }

    /** The first tap asks and a second within 4 s acts. */
    private void confirm(String name, String action, String hold) {
        if (action.equals(asking.get(name))) {
            send(name, action, hold);
            return;
        }
        asking.put(name, action);
        redraw();
        root.postDelayed(() -> {
            if (asking.remove(name, action)) redraw();
        }, ASK_MS);
    }

    private void send(String name, String action, String hold) {
        asking.remove(name);
        errors.remove(name);
        busy = name;
        redraw();
        String body = hold == null ? "{}" : "{\"hold\":\"" + hold + "\"}";
        String path = "/api/routines/" + Uri.encode(name);
        Bg.run(host, () -> action.equals("clear") ? NativeApi.delete(host, path + "/runs") : NativeApi.post(host, path + "/" + action, body), (value, e) -> {
            if (e != null) {
                errors.put(name, e.getMessage() == null ? "Could not reach the dashboard" : e.getMessage());
                busy = "";
                redraw();
                return;
            }
            if (action.equals("stop")) stopped.putAll(RoutineNotes.stopEntry(value, name, cards.cards));
            // the engine takes a moment to write its first step; look again after it has
            root.postDelayed(() -> {
                busy = "";
                redraw();
                seen = "";
                fetch();
            }, LOOK_AGAIN_MS);
        });
    }
}
