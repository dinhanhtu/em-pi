package us.ninosh.empi;

import android.app.Activity;
import android.net.Uri;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.time.ZoneId;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/** The "History" fold of a routine card: the last few runs, read when it opens and again when the routine's latest run changes. Each run opens to its steps; the newest starts open, as on the web. */
final class RoutineHistoryFold {
    private static final Map<String, List<RoutineHistory.Run>> RUNS = new HashMap<>();
    private static final Map<String, String> STAMP = new HashMap<>();
    private static final Map<String, String> ERROR = new HashMap<>();

    private RoutineHistoryFold() {}

    static void add(Activity host, Palette p, LinearLayout b, RoutineCards.Card c, RoutineGo go, Runnable redraw) {
        if (!c.hasRun) return;
        String key = "em-pi.inbox." + c.name + ".history";
        boolean open = PaneListPrefs.flag(host, key, false);
        b.addView(UiKit.button(host, p, "History" + (open ? " \u25b4" : " \u25be"), UiKit.PLAIN, v -> {
            PaneListPrefs.setFlag(host, key, !open);
            redraw.run();
        }), UiKit.wide(host, 6));
        if (!open) {
            // shutting it forgets what was read, so opening it again asks again, also after a failed read
            STAMP.remove(c.name);
            ERROR.remove(c.name);
            return;
        }
        if (!c.stamp.equals(STAMP.get(c.name))) load(host, c, redraw);
        String error = ERROR.get(c.name);
        if (error != null) RoutineNotes.line(host, b, error, p.bad);
        List<RoutineHistory.Run> runs = RUNS.get(c.name);
        if (runs == null) return;
        if (runs.isEmpty()) RoutineNotes.line(host, b, "No runs yet.", p.muted);
        for (int i = 0; i < runs.size(); i++) run(host, p, b, c.name, runs.get(i), i == 0, go, redraw);
    }

    private static void load(Activity host, RoutineCards.Card c, Runnable redraw) {
        STAMP.put(c.name, c.stamp);
        Bg.run(host, () -> NativeApi.get(host, "/api/routines/" + Uri.encode(c.name) + "/runs"), (json, e) -> {
            try {
                if (e != null || json == null) throw new java.io.IOException(e == null || e.getMessage() == null ? "Could not reach the dashboard" : e.getMessage());
                RUNS.put(c.name, RoutineHistory.parse(json, System.currentTimeMillis(), ZoneId.systemDefault()));
                ERROR.remove(c.name);
            } catch (java.io.IOException | org.json.JSONException bad) {
                ERROR.put(c.name, bad.getMessage());
            }
            redraw.run();
        });
    }

    private static void run(Activity host, Palette p, LinearLayout b, String routine, RoutineHistory.Run r, boolean first, RoutineGo go, Runnable redraw) {
        String key = "em-pi.inbox." + routine + ".run." + r.key + ".open";
        boolean open = PaneListPrefs.flag(host, key, first);
        TextView head = UiKit.text(host, (open ? "\u25b4 " : "\u25be ") + r.title, 13, p.text, true);
        head.setOnClickListener(v -> {
            PaneListPrefs.setFlag(host, key, !open);
            redraw.run();
        });
        b.addView(head, UiKit.lp(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT, UiKit.dp(host, 10), UiKit.dp(host, 8), 0, 0));
        if (!r.usage.isEmpty()) RoutineNotes.line(host, b, r.usage, p.muted);
        if (r.result != null) RoutineNotes.line(host, b, r.result, r.resultBad ? p.bad : p.muted);
        if (!open) return;
        OutputText.add(host, p, b, r.failure);
        for (RoutineSteps.Row row : r.rows) RoutineNotes.line(host, b, row.text, row.bad ? p.bad : p.muted);
        RunExtras.add(host, p, b, routine, r.key, go, redraw);
    }
}
