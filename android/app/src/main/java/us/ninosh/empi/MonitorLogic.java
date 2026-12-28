package us.ninosh.empi;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

/** The pure side of the Monitor screen's day half: GET /api/monitor as the server sends it, and the lines made of it (web Monitor.tsx, monitorLogic.ts). */
final class MonitorLogic {
    private MonitorLogic() {}

    static final class Pane {
        final String id;
        final String name;
        final String folder;
        final String status;
        final long forMs;
        final String title;
        final double context;
        final int changed;
        final int ahead;

        Pane(JSONObject o) {
            id = o.optString("paneId");
            name = o.optString("name");
            folder = o.optString("folder");
            status = o.optString("status");
            forMs = o.optLong("forMs");
            title = o.isNull("title") ? "" : o.optString("title");
            context = o.isNull("contextPercent") ? -1 : o.optDouble("contextPercent", -1);
            changed = o.optInt("changed");
            ahead = o.optInt("ahead");
        }
    }

    static final class Issue {
        final boolean high;
        final String text;
        /** Empty when the issue is not about one pane. */
        final String paneId;

        Issue(JSONObject o) {
            high = "high".equals(o.optString("level"));
            text = o.optString("text");
            paneId = o.isNull("paneId") ? "" : o.optString("paneId");
        }
    }

    static final class Project {
        final String name;
        final int panes;
        final int waiting;
        final int working;
        final int idle;
        /** Null when the project has no board. */
        final int[] board;

        Project(JSONObject o) {
            name = o.optString("project");
            panes = o.optInt("panes");
            waiting = o.optInt("waiting");
            working = o.optInt("working");
            idle = o.optInt("idle");
            JSONObject t = o.optJSONObject("tasks");
            board = t == null ? null : new int[] {t.optInt("todo"), t.optInt("inProgress"), t.optInt("blocked"), t.optInt("failed"), t.optInt("done")};
        }
    }

    static final class Day {
        final List<Pane> panes = new ArrayList<>();
        final List<Issue> issues = new ArrayList<>();
        final List<Project> projects = new ArrayList<>();
        final List<String> failedBoards = new ArrayList<>();
        int openTasks;

        int count(String status) {
            int n = 0;
            for (Pane p : panes) if (p.status.equals(status)) n++;
            return n;
        }
    }

    static Day parse(String json) throws JSONException {
        JSONObject o = new JSONObject(json);
        Day d = new Day();
        JSONArray panes = o.getJSONArray("panes");
        for (int i = 0; i < panes.length(); i++) d.panes.add(new Pane(panes.getJSONObject(i)));
        JSONArray issues = o.getJSONArray("issues");
        for (int i = 0; i < issues.length(); i++) d.issues.add(new Issue(issues.getJSONObject(i)));
        JSONArray projects = o.getJSONArray("projects");
        for (int i = 0; i < projects.length(); i++) d.projects.add(new Project(projects.getJSONObject(i)));
        JSONArray failed = o.optJSONArray("failedBoards");
        if (failed != null) for (int i = 0; i < failed.length(); i++) d.failedBoards.add(failed.optString(i));
        d.openTasks = o.optInt("openTasks");
        return d;
    }

    /** "3 panes · 1 working · 0 waiting · 2 to settle · 5 open tasks". */
    static String head(Day d) {
        return d.panes.size() + " panes \u00b7 " + d.count("working") + " working \u00b7 " + d.count("attention") + " waiting \u00b7 "
            + d.issues.size() + " to settle \u00b7 " + d.openTasks + " open tasks";
    }

    /** "waits for you 5m · context 62% · ↑2 unpushed · 3 changed". */
    static String paneSub(Pane p) {
        String state = "attention".equals(p.status) ? "waits for you" : "working".equals(p.status) ? "working" : "idle";
        List<String> bits = new ArrayList<>();
        bits.add(state + " " + SystemStripInfo.minutesLabel(Math.max(1, Math.round(p.forMs / 60000.0))));
        if (p.context >= 0) bits.add("context " + Math.round(p.context) + "%");
        if (p.ahead > 0) bits.add("\u2191" + p.ahead + " unpushed");
        if (p.changed > 0) bits.add(p.changed + " changed");
        return String.join(" \u00b7 ", bits);
    }

    /** "2 working, 1 waiting, 0 idle", or "no pane". */
    static String projectPanes(Project p) {
        return p.panes == 0 ? "no pane" : p.working + " working, " + p.waiting + " waiting, " + p.idle + " idle";
    }

    /** The board of a project: what is open and how much is done; null when it has no board. */
    static String projectBoard(Project p) {
        if (p.board == null) return null;
        int todo = p.board[0];
        int doing = p.board[1];
        int blocked = p.board[2];
        int failed = p.board[3];
        int done = p.board[4];
        String open = todo + doing + blocked + failed == 0 ? "no open tasks"
            : doing + " in progress, " + todo + " to do" + (blocked > 0 ? ", " + blocked + " blocked" : "") + (failed > 0 ? ", " + failed + " failed" : "");
        return open + " \u00b7 " + done + " done";
    }
}
