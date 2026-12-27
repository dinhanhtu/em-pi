package us.ninosh.empi;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

/** The saved messages as the server keeps them (mobile/snippet-routes.ts): reading the list and the bodies of its changes. */
final class ComposeSnippetData {
    /** One saved message; `project` is set when it is kept for one project's panes only. */
    static final class Snip {
        final String id;
        final String text;
        final String project;

        Snip(String id, String text, String project) {
            this.id = id;
            this.text = text;
            this.project = project;
        }
    }

    private ComposeSnippetData() {}

    static List<Snip> parse(String json) throws JSONException {
        JSONArray a = new JSONObject(json).getJSONArray("snippets");
        List<Snip> out = new ArrayList<>();
        for (int i = 0; i < a.length(); i++) {
            JSONObject o = a.optJSONObject(i);
            if (o == null || !o.has("id") || !o.has("text")) continue;
            out.add(new Snip(o.getString("id"), o.getString("text"), o.isNull("project") ? null : o.optString("project", null)));
        }
        return out;
    }

    /** The ones a pane of `project` shows: those for every project and those kept for this one. */
    static List<Snip> mine(List<Snip> all, String project) {
        List<Snip> out = new ArrayList<>();
        for (Snip s : all) if (s.project == null || s.project.equals(project)) out.add(s);
        return out;
    }

    /** POST /api/snippets: kept for the project when `scoped`, else for all. */
    static String addBody(String text, String project, boolean scoped) {
        return "{\"text\":" + JSONObject.quote(text) + ",\"project\":" + (scoped && project != null ? JSONObject.quote(project) : "null") + "}";
    }

    /** PUT /api/snippets/<id>: `scoped` null leaves the scope as it is (a message kept for another project). */
    static String editBody(String text, String project, Boolean scoped) {
        if (scoped == null) return "{\"text\":" + JSONObject.quote(text) + "}";
        return addBody(text, project, scoped);
    }

    /** POST /api/snippets/move: `by` is -1, 1 or "top". */
    static String moveBody(String id, String by) {
        String step = "top".equals(by) ? "\"top\"" : by;
        return "{\"id\":" + JSONObject.quote(id) + ",\"by\":" + step + "}";
    }

    /** What an edit's scope box starts as: null when the message belongs to another project and so has no box. */
    static Boolean scopeOf(Snip s, String project) {
        if (s.project == null) return project != null ? Boolean.FALSE : null;
        return s.project.equals(project) ? Boolean.TRUE : null;
    }
}
