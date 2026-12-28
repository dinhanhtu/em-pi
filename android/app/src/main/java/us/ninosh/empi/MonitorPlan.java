package us.ninosh.empi;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** The pure side of the Monitor screen's plan half: GET /api/monitor/plan, and the plan by pane (web monitorLogic.ts). */
final class MonitorPlan {
    private MonitorPlan() {}

    static final class Line {
        /** Where the line is in the saved plan: the server's line edits address it. */
        final int index;
        final String task;
        final String taskId;
        final String project;
        final int minutes;
        /** Empty when no pane fits the line yet. */
        final String paneId;
        final String pane;
        final int stage;
        final String why;
        final boolean skip;

        Line(int index, JSONObject o) {
            this.index = index;
            task = o.optString("task");
            taskId = o.isNull("taskId") ? "" : o.optString("taskId");
            project = o.optString("project");
            minutes = o.optInt("minutes");
            paneId = o.isNull("paneId") ? "" : o.optString("paneId");
            pane = o.isNull("pane") ? "" : o.optString("pane");
            // a plan saved before stages existed has none, which reads as stage 1
            stage = o.has("stage") ? o.optInt("stage", 1) : 1;
            why = o.optString("why");
            skip = o.optBoolean("skip");
        }
    }

    static final class Chat {
        final boolean you;
        final String text;

        Chat(JSONObject o) {
            you = "you".equals(o.optString("from"));
            text = o.optString("text");
        }
    }

    static final class Plan {
        final String day;
        final long madeAt;
        final String summary;
        /** Null for a plan saved before the model was recorded; empty for omp's own default. */
        final String model;
        final List<Line> lines = new ArrayList<>();
        final List<Chat> chat = new ArrayList<>();

        Plan(JSONObject o) throws JSONException {
            day = o.optString("for");
            madeAt = o.optLong("madeAt");
            summary = o.isNull("summary") ? "" : o.optString("summary");
            model = o.has("model") && !o.isNull("model") ? o.optString("model") : null;
            JSONArray rows = o.optJSONArray("lines");
            if (rows != null) for (int i = 0; i < rows.length(); i++) lines.add(new Line(i, rows.getJSONObject(i)));
            JSONArray talk = o.optJSONArray("chat");
            if (talk != null) for (int i = 0; i < talk.length(); i++) chat.add(new Chat(talk.getJSONObject(i)));
        }

        int minutes() {
            int n = 0;
            for (Line l : lines) if (!l.skip) n += l.minutes;
            return n;
        }
    }

    /** The settings the server keeps for the daily plan. */
    static final class Settings {
        final boolean enabled;
        final String time;
        final String tz;
        final boolean notify;
        /** Empty for omp's own default. */
        final String model;
        /** The panes the plan is written for; null for every pane. */
        final List<String> paneIds;

        Settings(JSONObject o) {
            enabled = o.optBoolean("enabled");
            time = o.optString("time", "17:30");
            tz = o.optString("tz", "");
            notify = o.optBoolean("notify");
            model = o.isNull("model") ? "" : o.optString("model");
            JSONArray ids = o.optJSONArray("paneIds");
            if (ids == null) {
                paneIds = null;
            } else {
                paneIds = new ArrayList<>();
                for (int i = 0; i < ids.length(); i++) paneIds.add(ids.optString(i));
            }
        }
    }

    /** The plan, whether one is being written (or failed), and the automatic run. */
    static final class State {
        final Plan plan;
        final Settings settings;
        final boolean working;
        /** Empty unless the last plan failed. */
        final String failure;
        final String autoState;
        final int autoStage;
        final String autoMessage;

        State(JSONObject o) throws JSONException {
            JSONObject p = o.optJSONObject("plan");
            plan = p == null ? null : new Plan(p);
            JSONObject cfg = o.optJSONObject("settings");
            settings = new Settings(cfg == null ? new JSONObject() : cfg);
            JSONObject s = o.optJSONObject("status");
            String st = s == null ? "idle" : s.optString("state");
            working = "working".equals(st);
            failure = "failed".equals(st) ? s.optString("error") : "";
            JSONObject a = o.optJSONObject("auto");
            autoState = a == null ? "off" : a.optString("state", "off");
            autoStage = a == null ? 0 : a.optInt("stage");
            autoMessage = a == null ? "" : a.optString("message");
        }

        /** An auto run that is writing or typing: the plan cannot be written again meanwhile. */
        boolean autoOn() {
            return "planning".equals(autoState) || "running".equals(autoState);
        }

        /** Worth polling fast: the answer is on its way. */
        boolean busy() {
            return working || autoOn();
        }
    }

    static State parse(String json) throws JSONException {
        return new State(new JSONObject(json));
    }

    /** One pane's share of the plan. */
    static final class Work {
        final String paneId;
        final String pane;
        final List<Line> lines = new ArrayList<>();
        int minutes;

        Work(String paneId, String pane) {
            this.paneId = paneId;
            this.pane = pane;
        }

        boolean allSkipped() {
            for (Line l : lines) if (!l.skip) return false;
            return true;
        }
    }

    /** The busiest pane first; the lines no pane could take come last. Within a pane the earlier stage comes first, then the plan's own order. */
    static List<Work> byPane(List<Line> lines) {
        Map<String, Work> groups = new LinkedHashMap<>();
        for (Line l : lines) {
            Work w = groups.get(l.paneId);
            if (w == null) {
                w = new Work(l.paneId, l.pane.isEmpty() ? "No pane yet" : l.pane);
                groups.put(l.paneId, w);
            }
            w.lines.add(l);
            if (!l.skip) w.minutes += l.minutes;
        }
        List<Work> out = new ArrayList<>(groups.values());
        for (Work w : out) Collections.sort(w.lines, (a, b) -> a.stage != b.stage ? Integer.compare(a.stage, b.stage) : Integer.compare(a.index, b.index));
        Collections.sort(out, (a, b) -> {
            boolean an = a.paneId.isEmpty();
            boolean bn = b.paneId.isEmpty();
            return an != bn ? (an ? 1 : -1) : Integer.compare(b.minutes, a.minutes);
        });
        return out;
    }
}
