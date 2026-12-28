package us.ninosh.empi;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/** The routine cards of the Inbox: what GET /api/routines says, worded as the web's routineLogic.ts does. */
final class RoutineCards {
    static final class Card {
        String name = "";
        String sub = "";
        String description = "";
        String folder;
        /** The routine's file, which the editor opens; null when this em does not say. */
        String file;
        String schedule = "";
        String next;
        String hold;
        String waiting = "";
        String resultLabel;
        String resultText;
        boolean resultBad;
        String live;
        /** "live", "stuck" or "idle" while {@link #live} is set. */
        String liveTone = "";
        String failure;
        /** "failed" (red), "attention" (amber) or "". */
        String tone = "";
        boolean hasRun;
        /** Changes whenever the latest run does, so an open History reads again. */
        String stamp = "";
        String runKey = "";
        boolean canRun = true;
        boolean canRetry;
        boolean canStop;
        boolean paused;
        boolean slow;
        /** What each step of the file does, in order. */
        List<RoutineSteps.Row> plan = new ArrayList<>();
        /** What the last run did, step by step, and the heading's count. */
        List<RoutineSteps.Row> steps = new ArrayList<>();
        String stepsCount = "";
        /** Set on a failed run that hit its agent's quota while the routine offers another agent. */
        RoutineAgents.Alt agents;
        /** Which model or agent the file's steps use, as the file declares them. */
        List<RoutineOptions.Option> options = new ArrayList<>();
        String loop;
        boolean gone;
        String status = "";
        /** Every step was skipped, so nothing ran. */
        String skipped;
        /** A failure repeated on every run, with Pause beside it. */
        String streak;
        /** What the Plan fold draws as a flow or a time line: the file's plan, the latest run and the step em is on now. */
        JSONArray planJson;
        JSONObject runJson;
        String runningStep;
    }

    final List<Card> cards = new ArrayList<>();
    /** One line per routine file em could not load: "file.yml: why". */
    final List<String> bad = new ArrayList<>();
    /** For each line of {@link #bad}, the file's path and em's reason, as the editor needs them. */
    final List<String[]> badFiles = new ArrayList<>();

    static RoutineCards parse(String json, long now, ZoneId zone) throws JSONException {
        JSONObject root = new JSONObject(json);
        JSONArray known = root.optJSONArray("known");
        JSONArray runs = root.optJSONArray("runs");
        boolean listed = root.optBoolean("listed", false);
        List<JSONObject> sorted = new ArrayList<>();
        for (int i = 0; runs != null && i < runs.length(); i++) if (runs.optJSONObject(i) != null) sorted.add(runs.optJSONObject(i));
        Collections.sort(sorted, (a, b) -> {
            int r = rank(a, now) - rank(b, now);
            return r != 0 ? r : b.optString("started").compareTo(a.optString("started"));
        });
        RoutineCards out = new RoutineCards();
        JSONArray refused = root.optJSONArray("bad");
        for (int i = 0; refused != null && i < refused.length(); i++) {
            JSONObject b = refused.optJSONObject(i);
            if (b == null) continue;
            out.bad.add(b.optString("file").replaceFirst("^.*/", "") + ": " + b.optString("error"));
            out.badFiles.add(new String[] {b.optString("file"), b.optString("error")});
        }
        List<String> ran = new ArrayList<>();
        for (JSONObject run : sorted) {
            String name = run.optString("routine");
            ran.add(name);
            JSONObject k = find(known, name);
            // em answered and lists no routine by this name: only its old runs are left, and nothing can start or retry them
            out.cards.add(card(name, k, run, listed && k == null, now, zone));
        }
        for (int i = 0; known != null && i < known.length(); i++) {
            JSONObject k = known.optJSONObject(i);
            if (k != null && !ran.contains(k.optString("name"))) out.cards.add(card(k.optString("name"), k, null, false, now, zone));
        }
        return out;
    }

    private static JSONObject find(JSONArray known, String name) {
        for (int i = 0; known != null && i < known.length(); i++) {
            JSONObject k = known.optJSONObject(i);
            if (k != null && name.equals(k.optString("name"))) return k;
        }
        return null;
    }

    private static Card card(String name, JSONObject k, JSONObject run, boolean gone, long now, ZoneId zone) {
        Card c = new Card();
        c.name = name;
        if (k != null) {
            c.description = k.optString("description");
            c.folder = InboxScope.projectOf(str(k, "project"), str(k, "cwd"));
            c.file = str(k, "file");
            c.schedule = RoutineWords.schedule(k);
            c.planJson = k.optJSONArray("plan");
            c.plan = RoutineSteps.plan(c.planJson);
            c.options = RoutineOptions.parse(k.optJSONArray("options"));
            c.loop = RoutineSteps.loop(k.optJSONObject("loop"), zone);
            c.next = RoutineWords.nextLine(str(k, "next"), now, zone);
            JSONObject hold = k.optJSONObject("paused");
            c.paused = hold != null;
            if (hold != null) c.hold = RoutineWords.holdLine(str(hold, "until"), zone);
            c.waiting = c.paused || str(k, "waiting") == null ? "" : k.optString("waiting");
        }
        if (run == null) {
            c.sub = "never run \u00b7 " + c.schedule;
            return c;
        }
        c.hasRun = true;
        c.runJson = run;
        c.runKey = run.optString("key");
        c.stamp = run.optString("key") + "|" + run.optString("status") + "|" + run.optString("finished");
        c.gone = gone;
        String status = run.optString("status");
        c.status = status;
        c.skipped = RoutineWords.skipped(run);
        int failedInRow = run.optInt("failedInRow", 0);
        if (status.equals("failed") && failedInRow >= 2 && !c.paused) c.streak = "The last " + failedInRow + " runs all failed. Pausing holds the routine until you resume it.";
        c.canRun = !gone && !status.equals("running") && !status.equals("waiting");
        c.canRetry = !gone && status.equals("failed");
        c.canStop = status.equals("running") || status.equals("waiting");
        c.sub = RoutineWords.runLine(run, now);
        String result = str(run, "result");
        JSONObject previous = run.optJSONObject("previous");
        if (result == null && previous != null) result = str(previous, "result");
        if (result != null && !result.isEmpty()) {
            c.resultLabel = (str(run, "result") != null ? "Last result" : "Previous run's result") + ": ";
            c.resultText = result;
            c.resultBad = RoutineWords.ciBad(result);
        }
        if (status.equals("failed")) c.failure = RoutineWords.failure(run);
        if (c.canRetry && RoutineAgents.quotaHit(c.failure)) c.agents = RoutineAgents.other(c.options);
        String[] live = RoutineWords.live(run, now, zone, k);
        if (live != null) {
            c.liveTone = live[0];
            c.live = live[1];
            c.slow = live.length > 2;
        }
        JSONObject cur = run.optJSONObject("current");
        boolean working = "live".equals(c.liveTone);
        if (cur != null && working) c.runningStep = cur.optString("step");
        JSONArray steps = run.optJSONArray("steps");
        if ((steps != null && steps.length() > 0) || (cur != null && working)) {
            c.steps = RoutineSteps.steps(steps, cur != null && working ? cur.optString("step") : null, zone);
            c.stepsCount = RoutineSteps.count(steps) + (working ? ", one running" : "");
        }
        c.tone = status.equals("failed") || "stuck".equals(c.liveTone) ? "failed" : status.equals("waiting") ? "attention" : "";
        return c;
    }

    private static int rank(JSONObject run, long now) {
        String s = run.optString("status");
        if (s.equals("failed") || s.equals("waiting")) return 0;
        String[] live = RoutineWords.live(run, now, ZoneId.systemDefault(), null);
        if (live != null && live[0].equals("stuck")) return 0;
        return s.equals("running") ? 1 : 2;
    }

    static String str(JSONObject o, String key) {
        return o.isNull(key) ? null : o.optString(key, null);
    }
}
