package us.ninosh.empi;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

/** Which project an Inbox question belongs to and what waits in each (web routineLogic.ts: projectChips, inProject, projectAttention). */
final class InboxScope {
    /** Stored when the filter is "All": an empty pick means "No project". */
    static final String ALL = "*";
    private static final long STUCK_AFTER_MS = 15 * 60_000L;

    static final class Chip {
        /** "" stands for routines that belong to no project. */
        final String folder;
        final String name;

        Chip(String folder, String name) {
            this.folder = folder;
            this.name = name;
        }
    }

    private static final class Known {
        final String name;
        final String project;

        Known(String name, String project) {
            this.name = name;
            this.project = project;
        }
    }

    private static final class Run {
        final String routine;
        final boolean failed;
        /** Marked running but nothing runs it (web liveNote tone "stuck"): fixed by the person, so it counts as waiting. */
        final boolean stuck;

        Run(String routine, boolean failed, boolean stuck) {
            this.routine = routine;
            this.failed = failed;
            this.stuck = stuck;
        }
    }

    private final List<Known> known = new ArrayList<>();
    private final List<Run> runs = new ArrayList<>();

    /** GET /api/routines. Whether a run is stuck depends on the clock, so it is worked out here once per read. */
    static InboxScope parse(String json, long now) throws JSONException {
        JSONObject root = new JSONObject(json);
        InboxScope s = new InboxScope();
        JSONArray k = root.optJSONArray("known");
        for (int i = 0; k != null && i < k.length(); i++) {
            JSONObject o = k.optJSONObject(i);
            if (o != null) s.known.add(new Known(o.optString("name"), projectOf(text(o, "project"), text(o, "cwd"))));
        }
        JSONArray r = root.optJSONArray("runs");
        for (int i = 0; r != null && i < r.length(); i++) {
            JSONObject o = r.optJSONObject(i);
            if (o != null) s.runs.add(new Run(o.optString("routine"), "failed".equals(o.optString("status")), stuck(o, now)));
        }
        return s;
    }

    private static String text(JSONObject o, String key) {
        return o.isNull(key) ? null : o.optString(key, null);
    }

    private static boolean stuck(JSONObject run, long now) {
        if (!"running".equals(run.optString("status")) || run.optBoolean("live", false)) return false;
        if (run.optJSONObject("current") != null) return true;
        JSONArray steps = run.optJSONArray("steps");
        int n = steps == null ? 0 : steps.length();
        for (int i = 0; i < n; i++) {
            JSONObject s = steps.optJSONObject(i);
            // a step waiting to try again is the run working as meant
            if (s != null && "retry".equals(s.optString("status")) && !s.isNull("retryAt")) return false;
        }
        try {
            return n == 0 && now - Instant.parse(run.optString("started")).toEpochMilli() > STUCK_AFTER_MS;
        } catch (RuntimeException e) {
            return false;
        }
    }

    /** The project folder the named routine belongs to, or null when it names none or is not known. */
    String folderOf(String routine) {
        for (Known k : known) if (k.name.equals(routine)) return k.project;
        return null;
    }

    /** The routine's project folder, or null when it names none. */
    static String projectOf(String project, String cwd) {
        if (project != null && !project.isEmpty()) return project;
        return cwd != null && (cwd.startsWith("/") || cwd.startsWith("~")) ? cwd : null;
    }

    /** "shop" for /home/me/code/shop, "home" for ~. */
    static String projectName(String folder) {
        if (folder.equals("~")) return "home";
        String trimmed = folder.replaceAll("/+$", "");
        String last = trimmed.substring(trimmed.lastIndexOf('/') + 1);
        return last.isEmpty() ? folder : last;
    }

    /** What the Inbox can be narrowed to: each project that has a routine, plus "No project" when some have none. Empty unless there is a choice. */
    List<Chip> chips() {
        Set<String> folders = new LinkedHashSet<>();
        boolean none = false;
        for (Known k : known) {
            if (k.project == null) none = true;
            else folders.add(k.project);
        }
        List<Chip> chips = new ArrayList<>();
        for (String f : folders) chips.add(new Chip(f, projectName(f)));
        Collections.sort(chips, (a, b) -> a.name.compareToIgnoreCase(b.name));
        if (chips.size() + (none ? 1 : 0) < 2) return new ArrayList<>();
        if (none) chips.add(new Chip("", "No project"));
        return chips;
    }

    /** Whether a routine shows under the pick (null shows everything). */
    boolean inProject(String pick, String routine) {
        if (pick == null) return true;
        String project = null;
        for (Known k : known) {
            if (k.name.equals(routine)) {
                project = k.project;
                break;
            }
        }
        return (project == null ? "" : project).equals(pick);
    }

    /** A stored pick against the current chips: null (All) when none matches. */
    static String validPick(String stored, List<Chip> chips) {
        if (ALL.equals(stored)) return null;
        for (Chip c : chips) if (c.folder.equals(stored)) return stored;
        return null;
    }

    /** Open questions plus failed or stuck runs in the pick (null sums every project). */
    int attention(String pick, List<String> openGateRoutines) {
        int n = 0;
        for (String routine : openGateRoutines) if (inProject(pick, routine)) n++;
        for (Run r : runs) if ((r.failed || r.stuck) && inProject(pick, r.routine)) n++;
        return n;
    }
}
