package us.ninosh.empi;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

/** The pure side of what the Monitor screen lets you change: the pane scope, a line's stage and pane, the plan settings and what Send posts (web Monitor.tsx). */
final class MonitorPlanEdit {
    private MonitorPlanEdit() {}

    /** The stages a line can be moved to: one past the last in use, at most 9. */
    static int stages(List<MonitorPlan.Line> lines) {
        int top = 1;
        for (MonitorPlan.Line l : lines) top = Math.max(top, l.stage);
        return Math.min(9, top + 1);
    }

    static String stageLabel(int stage) {
        return stage == 1 ? "1 (first)" : String.valueOf(stage);
    }

    /** The panes a line can be given: one that waits for the person is taken off the list. */
    static List<MonitorLogic.Pane> assignable(List<MonitorLogic.Pane> panes) {
        List<MonitorLogic.Pane> out = new ArrayList<>();
        for (MonitorLogic.Pane p : panes) if (!"attention".equals(p.status)) out.add(p);
        return out;
    }

    /** A saved choice none of whose panes is still there counts as every pane (null). */
    static List<String> live(List<String> chosen, List<MonitorLogic.Pane> panes) {
        if (chosen == null) return null;
        for (MonitorLogic.Pane p : panes) if (chosen.contains(p.id)) return chosen;
        return null;
    }

    static boolean on(List<String> live, String id) {
        return live == null || live.contains(id);
    }

    /**
     * The scope after one pane is ticked or unticked: null for every pane, the panes otherwise. An empty list means the
     * change would leave no pane, so nothing is changed.
     */
    static List<String> flip(List<String> chosen, List<MonitorLogic.Pane> panes, String id) {
        List<String> live = live(chosen, panes);
        List<String> now = new ArrayList<>();
        for (MonitorLogic.Pane p : panes) if (on(live, p.id) != p.id.equals(id)) now.add(p.id);
        if (now.isEmpty()) return now;
        return now.size() == panes.size() ? null : now;
    }

    static String scopeJson(List<String> ids) {
        return "{\"paneIds\":" + (ids == null ? "null" : new JSONArray(ids).toString()) + "}";
    }

    static String settingsJson(boolean enabled, String time, String tz, boolean notify, String model) {
        return "{\"enabled\":" + enabled + ",\"time\":" + JSONObject.quote(time) + ",\"tz\":" + JSONObject.quote(tz)
            + ",\"notify\":" + notify + ",\"model\":" + JSONObject.quote(model.trim()) + "}";
    }

    static String time(int hour, int minute) {
        return String.format(java.util.Locale.ROOT, "%02d:%02d", hour, minute);
    }

    /** The hour and minute of "HH:MM", or 17:30 for anything else. */
    static int[] parseTime(String hhmm) {
        if (hhmm != null && hhmm.matches("\\d{2}:\\d{2}")) return new int[] {Integer.parseInt(hhmm.substring(0, 2)), Integer.parseInt(hhmm.substring(3))};
        return new int[] {17, 30};
    }

    /** The body of one line edit: the field is already JSON, like "stage":2. */
    static String lineJson(int index, String field) {
        return "{\"index\":" + index + "," + field + "}";
    }

    static String paneField(String paneId) {
        return "\"paneId\":" + (paneId == null ? "null" : JSONObject.quote(paneId));
    }

    /** The question before Send, naming the model and account it will use when they were chosen. */
    static String confirm(String pane, String model, String accountLabel) {
        return "Type this day's plan into " + pane + (model.isEmpty() ? "" : ", on " + model) + (accountLabel.isEmpty() ? "" : ", on account " + accountLabel) + "?";
    }

    /** What Send posts, in order: the model, then the account, then the plan itself. Each step is {path, json}. */
    static List<String[]> sendSteps(String paneId, String model, String account, String text) {
        String base = "/api/panes/" + GitLogic.enc(paneId);
        List<String[]> steps = new ArrayList<>();
        if (!model.isEmpty()) steps.add(new String[] {base + "/model", "{\"model\":" + JSONObject.quote(model) + "}"});
        if (!account.isEmpty()) steps.add(new String[] {base + "/pin-account", "{\"account\":" + JSONObject.quote(account) + "}"});
        steps.add(new String[] {base + "/reply", "{\"text\":" + JSONObject.quote(text) + "}"});
        return steps;
    }
}
