package us.ninosh.empi;

import android.app.Activity;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.json.JSONObject;

import java.io.IOException;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * "Show sessions" under a run's steps (web StepSessions): the agent sessions the steps started, each with its context and
 * what it waits to be told, to open on the dashboard, resume in a pane here, or compact first when its context is full.
 */
final class RoutineSessionsFold {
    private static final Map<String, List<RoutineSessions.Session>> LISTS = new HashMap<>();
    private static final Map<String, String> ERROR = new HashMap<>();
    private static final Set<String> LOADING = new HashSet<>();
    private static final Set<String> TRIED = new HashSet<>();
    // a session asked "Start it?" once; the second tap within 5 s starts it, as on the web
    private static final Set<String> ASKED = new HashSet<>();
    private static final Set<String> STARTING = new HashSet<>();
    private static final String RESUME = "resume";
    private static final Handler LATER = new Handler(Looper.getMainLooper());

    private RoutineSessionsFold() {}

    static void add(Activity host, Palette p, LinearLayout b, String routine, String runKey, RoutineGo go, Runnable redraw) {
        String key = routine + "/" + runKey;
        List<RoutineSessions.Session> list = LISTS.get(key);
        boolean loading = LOADING.contains(key);
        b.addView(UiKit.button(host, p, loading ? "Loading\u2026" : list == null ? "Show sessions" : "Reload sessions", UiKit.PLAIN, v -> {
            if (loading) return;
            load(host, routine, runKey, redraw);
            redraw.run();
        }), UiKit.wide(host, 6));
        RoutineNotes.line(host, b, ERROR.get(key), p.bad);
        RoutineNotes.line(host, b, ERROR.get(RESUME), p.bad);
        if (list == null) return;
        if (list.isEmpty()) RoutineNotes.line(host, b, "No step left an agent session.", p.muted);
        for (RoutineSessions.Session s : list) card(host, p, b, s, go, redraw);
    }

    /** The sessions a run started, read once when first asked for and without a button; null until they arrive, or when the read failed. */
    static List<RoutineSessions.Session> quiet(Activity host, String routine, String runKey, Runnable redraw) {
        String key = routine + "/" + runKey;
        if (!LISTS.containsKey(key) && !LOADING.contains(key) && TRIED.add(key)) load(host, routine, runKey, redraw);
        return LISTS.get(key);
    }

    private static void load(Activity host, String routine, String runKey, Runnable redraw) {
        String key = routine + "/" + runKey;
        LOADING.add(key);
        ERROR.remove(key);
        Bg.run(host, () -> NativeApi.get(host, "/api/routines/" + Uri.encode(routine) + "/sessions?key=" + Uri.encode(runKey)), (json, e) -> {
            LOADING.remove(key);
            try {
                if (e != null || json == null) throw new IOException(e == null || e.getMessage() == null ? "Could not reach the dashboard" : e.getMessage());
                LISTS.put(key, RoutineSessions.parse(json));
            } catch (IOException | org.json.JSONException bad) {
                ERROR.put(key, bad.getMessage());
            }
            redraw.run();
        });
    }

    private static void card(Activity host, Palette p, LinearLayout b, RoutineSessions.Session s, RoutineGo go, Runnable redraw) {
        Card c = new Card(host);
        c.body.addView(UiKit.text(host, s.title, 14, p.text, true));
        RoutineNotes.line(host, c.body, s.line(), p.muted);
        if (s.context != null) RoutineNotes.line(host, c.body, "Context " + s.context, s.tone == PaneHeadFormat.OK ? p.muted : s.tone == PaneHeadFormat.WARN ? p.amber : p.bad);
        if (s.needsYou != null) RoutineNotes.line(host, c.body, "Needs your OK: " + s.needsYou, p.amber);
        LinearLayout row = UiKit.row(host);
        row.addView(UiKit.button(host, p, "Open", UiKit.PLAIN, v -> go.openSession.accept(s.id)));
        boolean busy = STARTING.contains(s.id);
        row.addView(UiKit.button(host, p, busy ? "Starting\u2026" : ASKED.contains(s.id) ? "Start it?" : "Resume", UiKit.PLAIN, v -> {
            if (busy) return;
            if (ASKED.add(s.id)) {
                LATER.postDelayed(() -> {
                    if (ASKED.remove(s.id)) redraw.run();
                }, 5000);
            } else {
                ASKED.remove(s.id);
                resume(host, s.id, false, go, redraw);
            }
            redraw.run();
        }));
        if (s.canCompact()) {
            row.addView(UiKit.button(host, p, "Compact", UiKit.PLAIN, v -> {
                if (!busy) AskConfirm.show(host, p, "Resume this session and compact its context? It is busy while it summarises.", "Yes", yes -> {
                    if (yes) resume(host, s.id, true, go, redraw);
                });
            }));
        }
        c.body.addView(row, UiKit.wide(host, 6));
        b.addView(c, UiKit.wide(host, 8));
    }

    /** Starts the session in a pane and opens it; `compact` first waits for the agent to be idle and types /compact. */
    private static void resume(Activity host, String id, boolean compact, RoutineGo go, Runnable redraw) {
        STARTING.add(id);
        ERROR.remove(RESUME);
        Bg.run(host, () -> new JSONObject(NativeApi.post(host, "/api/sessions/" + Uri.encode(id) + "/resume", "{}")).optString("paneId"), (pane, e) -> {
            if (e != null || pane == null || pane.isEmpty()) {
                STARTING.remove(id);
                ERROR.put(RESUME, e == null ? "The session did not start" : e.getMessage());
                redraw.run();
            } else if (!compact) {
                STARTING.remove(id);
                redraw.run();
                go.openPane.accept(pane);
            } else {
                new PaneStewIdle(host).start(() -> NativeApi.post(host, PaneHeadHttp.path(pane, "compact"), "{}"), () -> { }, (end, err) -> {
                    STARTING.remove(id);
                    redraw.run();
                    go.openPane.accept(pane);
                });
            }
        });
    }
}
