package us.ninosh.empi;

import android.app.Activity;
import android.net.Uri;
import android.widget.LinearLayout;

import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/** "Show output" under a run's steps (web StepOutputs): what each step printed, fetched when asked for, since the polled list carries none. */
final class RoutineOutputsFold {
    private static final Map<String, List<RoutineOutputs.Out>> LOADED = new HashMap<>();
    private static final Map<String, String> ERROR = new HashMap<>();
    private static final Set<String> LOADING = new HashSet<>();
    /** A run whose output file was dropped will not get it back. */
    private static final Set<String> GONE = new HashSet<>();

    private RoutineOutputsFold() {}

    static void add(Activity host, Palette p, LinearLayout b, String routine, String runKey, Runnable redraw) {
        String id = routine + "|" + runKey;
        String pref = "em-pi.inbox." + routine + ".run." + runKey + ".output";
        if (GONE.contains(id)) {
            RoutineNotes.line(host, b, "That run's output is gone.", p.muted);
            return;
        }
        if (!PaneListPrefs.flag(host, pref, false)) {
            b.addView(UiKit.button(host, p, "Show output", UiKit.PLAIN, v -> {
                PaneListPrefs.setFlag(host, pref, true);
                redraw.run();
            }), UiKit.wide(host, 6));
            // shutting it forgets what was read, so showing it again reads the run's output again
            LOADED.remove(id);
            ERROR.remove(id);
            return;
        }
        boolean busy = LOADING.contains(id);
        LinearLayout bar = UiKit.row(host);
        bar.addView(UiKit.button(host, p, "Hide output", UiKit.PLAIN, v -> {
            PaneListPrefs.setFlag(host, pref, false);
            redraw.run();
        }), UiKit.lp(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT, 0, 0, UiKit.dp(host, 8), 0));
        android.widget.Button reload = UiKit.button(host, p, busy ? "Loading\u2026" : LOADED.containsKey(id) ? "Reload output" : "Load output", UiKit.PLAIN, v -> {
            ERROR.remove(id);
            load(host, routine, runKey, pref, redraw);
        });
        reload.setEnabled(!busy);
        bar.addView(reload);
        b.addView(bar, UiKit.wide(host, 6));
        // an output left open is read at once; a failed read waits for the Load button instead of looping
        if (!busy && !LOADED.containsKey(id) && !ERROR.containsKey(id)) load(host, routine, runKey, pref, redraw);
        RoutineNotes.line(host, b, ERROR.get(id), p.bad);
        List<RoutineOutputs.Out> steps = LOADED.get(id);
        if (steps == null) return;
        if (steps.isEmpty()) RoutineNotes.line(host, b, "No step printed anything.", p.muted);
        for (RoutineOutputs.Out o : steps) {
            RoutineNotes.line(host, b, o.heading(), p.muted);
            OutputText.add(host, p, b, o.text);
        }
    }

    /** What a run's steps printed, read once when first asked for; null until it arrives (see {@link #error} for a failed read). */
    static List<RoutineOutputs.Out> read(Activity host, String routine, String runKey, Runnable redraw) {
        String id = routine + "|" + runKey;
        if (!LOADED.containsKey(id) && !LOADING.contains(id) && !ERROR.containsKey(id) && !GONE.contains(id)) load(host, routine, runKey, null, redraw);
        return LOADED.get(id);
    }

    static boolean gone(String routine, String runKey) {
        return GONE.contains(routine + "|" + runKey);
    }

    static String error(String routine, String runKey) {
        return ERROR.get(routine + "|" + runKey);
    }

    private static void load(Activity host, String routine, String runKey, String pref, Runnable redraw) {
        String id = routine + "|" + runKey;
        LOADING.add(id);
        Bg.run(host, () -> NativeApi.get(host, "/api/routines/" + Uri.encode(routine) + "/output?key=" + Uri.encode(runKey)), (json, e) -> {
            LOADING.remove(id);
            try {
                if (e instanceof NativeApi.Refusal && ((NativeApi.Refusal) e).status == 404) {
                    GONE.add(id);
                    if (pref != null) PaneListPrefs.setFlag(host, pref, false);
                } else if (e != null || json == null) {
                    ERROR.put(id, e == null || e.getMessage() == null ? "Could not reach the dashboard" : e.getMessage());
                } else {
                    LOADED.put(id, RoutineOutputs.parse(json));
                }
            } catch (org.json.JSONException bad) {
                ERROR.put(id, "The dashboard sent something unreadable");
            }
            redraw.run();
        });
    }
}
