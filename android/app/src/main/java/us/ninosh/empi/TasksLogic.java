package us.ninosh.empi;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** What the Tasks screen says and decides (web Tasks.tsx, TaskRow.tsx and logic.ts), kept apart from the views so it can be tested. */
final class TasksLogic {
    static final String[] STATUSES = {"todo", "in-progress", "blocked", "failed", "done", "all"};
    static final String[] SETTABLE = {"todo", "in-progress", "done", "blocked", "failed"};

    private TasksLogic() {}

    static final class Task {
        final String id;
        final String feature;
        final String description;
        final String status;
        /** Set only when every project is listed together. */
        final String project;

        Task(String id, String feature, String description, String status, String project) {
            this.id = id;
            this.feature = feature;
            this.description = description;
            this.status = status;
            this.project = project;
        }
    }

    /** `GET /api/em/tasks`: the project the server settled on, the ones with a board, the tasks, and the boards it could not read. */
    static final class Listing {
        final String project;
        final List<String> projects = new ArrayList<>();
        final List<Task> tasks = new ArrayList<>();
        final List<String> failed = new ArrayList<>();

        Listing(String json) throws JSONException {
            JSONObject o = new JSONObject(json);
            project = o.optString("project", "");
            strings(o.optJSONArray("projects"), projects);
            strings(o.optJSONArray("failed"), failed);
            JSONArray a = o.getJSONArray("tasks");
            for (int i = 0; i < a.length(); i++) {
                JSONObject t = a.getJSONObject(i);
                tasks.add(new Task(t.getString("task_id"), t.optString("feature_slug", ""), t.optString("description", ""), t.optString("status", ""),
                    t.isNull("project") ? null : t.optString("project", null)));
            }
        }

        private static void strings(JSONArray a, List<String> out) {
            if (a != null) for (int i = 0; i < a.length(); i++) out.add(a.optString(i));
        }
    }

    /** What a search box offers to complete: features, ids and descriptions. */
    static List<String> names(Listing listing) {
        List<String> out = new ArrayList<>();
        if (listing != null) for (Task t : listing.tasks) {
            out.add(t.feature);
            out.add(t.id);
            out.add(t.description);
        }
        return out;
    }

    /** The tasks whose project, feature, id, description or status hold every word typed (any case, any order). */
    static List<Task> filter(List<Task> tasks, String query) {
        List<String> words = new ArrayList<>(Arrays.asList(query.toLowerCase().trim().split("\\s+")));
        words.remove("");
        List<Task> out = new ArrayList<>();
        for (Task t : tasks) {
            String all = ((t.project == null ? "" : t.project) + " " + t.feature + " " + t.id + " " + t.description + " " + t.status).toLowerCase();
            boolean every = true;
            for (String w : words) every &= all.contains(w);
            if (every) out.add(t);
        }
        return out;
    }

    /** Project, then feature, in the order first met, so "all projects" reads as one list per project. */
    static Map<String, Map<String, List<Task>>> group(List<Task> tasks) {
        Map<String, Map<String, List<Task>>> out = new LinkedHashMap<>();
        for (Task t : tasks) {
            Map<String, List<Task>> features = out.computeIfAbsent(t.project == null ? "" : t.project, k -> new LinkedHashMap<>());
            features.computeIfAbsent(t.feature, k -> new ArrayList<>()).add(t);
        }
        return out;
    }

    /** The one chip a shut filter shows: the status, and the project when there is a choice of them. */
    static String filterLabel(String status, String project, int projectCount) {
        return projectCount > 1 ? status + " \u00b7 " + ("all".equals(project) ? "All projects" : project) : status;
    }

    /** What to type into an agent to start on a task. */
    static String prompt(Task t, String project) {
        return "Work on the " + project + " task " + t.id + ": " + t.description.replaceAll("\\s+", " ").trim();
    }

    /** The panes a task can go to: agents, the task's own project first, then idle before working before needs-you. */
    static List<PaneInfo> targets(List<PaneInfo> panes, String project) {
        List<PaneInfo> out = new ArrayList<>();
        for (PaneInfo p : panes) if (p.agent != null && !p.agent.isEmpty()) out.add(p);
        out.sort((a, b) -> {
            int own = Boolean.compare(b.project().equals(project), a.project().equals(project));
            return own != 0 ? own : Integer.compare(rank(a.status), rank(b.status));
        });
        return out;
    }

    private static int rank(String status) {
        return "idle".equals(status) ? 0 : "working".equals(status) ? 1 : 2;
    }

    /** The label and value rows a task's detail shows; what the board has no value for is left out. */
    static List<String[]> facts(JSONObject d) {
        List<String[]> rows = new ArrayList<>();
        add(rows, "Phase", text(d, "phase"));
        String file = text(d, "file_path");
        add(rows, "File", file == null ? null : file.replace("`", ""));
        long spent = Math.round(d.optDouble("time_spent_mins", 0));
        long hand = Math.round(d.optDouble("human_time_mins", 0));
        add(rows, "Spent", spent > 0 ? SystemStripInfo.minutesLabel(spent) + (hand > 0 ? " (" + SystemStripInfo.minutesLabel(hand) + " by hand)" : "")
            : hand > 0 ? SystemStripInfo.minutesLabel(hand) + " by hand" : null);
        double tokens = d.optDouble("total_tokens", 0);
        add(rows, "Tokens", tokens > 0 ? PaneHeadFormat.compact(tokens) + (d.optBoolean("tokens_estimated") ? " (estimate)" : "") : null);
        add(rows, "Done by", text(d, "implementer"));
        add(rows, "Lane", text(d, "lane"));
        String at = text(d, "updated_at");
        add(rows, "Updated", at == null ? null : at.substring(0, Math.min(16, at.length())).replace('T', ' '));
        return rows;
    }

    private static void add(List<String[]> rows, String label, String value) {
        if (value != null) rows.add(new String[] {label, value});
    }

    private static String text(JSONObject o, String key) {
        return o.isNull(key) ? null : o.optString(key, null);
    }
}
