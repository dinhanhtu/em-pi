package us.ninosh.empi;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.IOException;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/** What the Projects screen says and decides (web logic.ts and projectOrder.ts), kept apart from the views so it can be tested. */
final class ProjectsLogic {
    static final String RECENT_KEY = "em-pi.projects.recent";
    static final String[] AGENTS = {"omp", "claude", "agy"};
    private static final int RECENT_MAX = 6;

    private ProjectsLogic() {}

    /** A project and whether it was opened lately. */
    static final class Entry {
        final StewardAtProjects.Project project;
        final boolean recent;

        Entry(StewardAtProjects.Project project, boolean recent) {
            this.project = project;
            this.recent = recent;
        }
    }

    /** The projects as `GET /api/projects` lists them, plus where a new pane opens ("rex", "tmux", "pty" or ""). */
    static final class Listing {
        final List<StewardAtProjects.Project> projects = new ArrayList<>();
        String opens = "";

        Listing(String json) throws JSONException {
            JSONObject o = new JSONObject(json);
            JSONArray a = o.getJSONArray("projects");
            for (int i = 0; i < a.length(); i++) {
                JSONObject j = a.getJSONObject(i);
                projects.add(new StewardAtProjects.Project(j.getString("name"), j.optBoolean("git"), j.optInt("open", 0)));
            }
            opens = o.optString("opens", "");
        }
    }

    /** What a tapped row opens to, as `GET /api/projects/detail` answers: git state, the panes working in the project and its latest sessions. */
    static final class Detail {
        /** Null when the folder is no repository. */
        final String git;
        /** The last commit as "2h ago: fix it"; null without one. */
        final String commit;
        final List<String[]> panes = new ArrayList<>(); // id, name, "agent · status"
        final List<String[]> sessions = new ArrayList<>(); // id, title, "omp · 2h ago"

        Detail(String json, long now) throws JSONException {
            JSONObject o = new JSONObject(json);
            JSONObject g = o.optJSONObject("git");
            git = PaneHeadFormat.gitLabel(g);
            String subject = g == null || g.isNull("subject") ? "" : g.optString("subject");
            long at = g == null || g.isNull("at") ? 0 : g.optLong("at");
            commit = subject.isEmpty() ? null : at > 0 ? StatsLogic.agoLabel(at, now) + ": " + subject : subject;
            JSONArray ps = o.optJSONArray("panes");
            for (int i = 0; ps != null && i < ps.length(); i++) {
                JSONObject p = ps.getJSONObject(i);
                List<String> tail = new ArrayList<>();
                if (!p.isNull("agent")) tail.add(p.optString("agent"));
                tail.add(statusLabel(p.optString("status")));
                panes.add(new String[] {p.getString("paneId"), p.optString("name"), String.join(" \u00b7 ", tail)});
            }
            JSONArray ss = o.optJSONArray("sessions");
            for (int i = 0; ss != null && i < ss.length(); i++) {
                JSONObject s = ss.getJSONObject(i);
                sessions.add(new String[] {s.getString("id"), s.optString("title"), s.optString("agent") + " \u00b7 " + StatsLogic.agoLabel(s.optLong("updated"), now)});
            }
        }
    }

    static String statusLabel(String status) {
        return status.equals("attention") ? "needs you" : status;
    }

    /** Up to six projects opened lately first (newest first), the rest in the server's order. */
    static List<Entry> order(List<StewardAtProjects.Project> projects, List<String> recent) {
        Map<String, StewardAtProjects.Project> byName = new HashMap<>();
        for (StewardAtProjects.Project p : projects) byName.put(p.name, p);
        List<String> picked = new ArrayList<>();
        for (String n : recent) if (byName.containsKey(n) && !picked.contains(n) && picked.size() < RECENT_MAX) picked.add(n);
        Set<String> promoted = new HashSet<>(picked);
        List<Entry> out = new ArrayList<>();
        for (String n : picked) out.add(new Entry(byName.get(n), true));
        for (StewardAtProjects.Project p : projects) if (!promoted.contains(p.name)) out.add(new Entry(p, false));
        return out;
    }

    /** Projects whose name holds every word of the query, any case and order. */
    static List<StewardAtProjects.Project> filter(List<StewardAtProjects.Project> projects, String query) {
        List<String> words = new ArrayList<>(Arrays.asList(query.toLowerCase().trim().split("\\s+")));
        words.remove("");
        List<StewardAtProjects.Project> out = new ArrayList<>();
        for (StewardAtProjects.Project p : projects) {
            String name = p.name.toLowerCase();
            boolean all = true;
            for (String w : words) all &= name.contains(w);
            if (all) out.add(p);
        }
        return out;
    }

    static String sub(Entry e) {
        List<String> parts = new ArrayList<>();
        if (e.recent) parts.add("recent");
        parts.add(e.project.git ? "git" : "folder");
        if (e.project.open > 0) parts.add(e.project.open + " pane" + (e.project.open == 1 ? "" : "s") + " open");
        return String.join(" \u00b7 ", parts);
    }

    static String openHint(String target) {
        if (target == null || target.isEmpty()) return null;
        return target.equals("pty") ? "Opens in this app" : "Opens in " + target;
    }

    static String openFailNote(String error) {
        if (error.startsWith("tmux could not open it")) return "The workstation's terminal would not open a window. Try again in a moment, or open the project at the computer.";
        return error;
    }

    /** A call that does something on the workstation can have done it though its reply never came: no answer at all, or a proxy timeout (502 to 504). */
    static boolean mayStillRun(IOException e) {
        if (!(e instanceof NativeApi.Refusal)) return true;
        int s = ((NativeApi.Refusal) e).status;
        return s >= 502 && s <= 504;
    }

    /** true = it did open, false = a reachable server says it did not, null = the dashboard stayed unreachable. */
    static String openBlipNote(Boolean opened) {
        if (opened == null) return "The dashboard can't be reached. Try again in a moment.";
        return opened ? "It opened on the workstation \u2014 it is in Panes now." : "It did not open. Try again.";
    }

    /** Whether the project's live open count went above `before` in this read of the list. */
    static boolean opened(List<StewardAtProjects.Project> projects, String name, int before) {
        for (StewardAtProjects.Project p : projects) if (p.name.equals(name)) return p.open > before;
        return false;
    }

    /** A rex window has no tmux session for a terminal to attach to, so its console is the pane page itself. */
    static boolean rexPane(String id) {
        return id.startsWith("rx:");
    }
}
