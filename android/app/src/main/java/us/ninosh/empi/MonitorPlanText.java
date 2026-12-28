package us.ninosh.empi;

import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.TreeMap;
import java.util.TreeSet;

/** The words of the plan: its run order, the text Send types, the day and the lines under a task (web monitorLogic.ts, Monitor.tsx). */
final class MonitorPlanText {
    private MonitorPlanText() {}

    /** "First 3 tasks, together on 2 panes · 1 h 30 min", one per stage; skipped lines do not count. */
    static List<String> stageRuns(List<MonitorPlan.Line> lines) {
        Map<Integer, int[]> by = new TreeMap<>();
        Map<Integer, TreeSet<String>> panes = new TreeMap<>();
        for (MonitorPlan.Line l : lines) {
            if (l.skip) continue;
            int[] s = by.get(l.stage);
            if (s == null) {
                s = new int[2];
                by.put(l.stage, s);
                panes.put(l.stage, new TreeSet<>());
            }
            s[0]++;
            s[1] += l.minutes;
            if (!l.paneId.isEmpty()) panes.get(l.stage).add(l.paneId);
        }
        List<String> out = new ArrayList<>();
        for (Map.Entry<Integer, int[]> e : by.entrySet()) {
            int n = panes.get(e.getKey()).size();
            out.add((e.getKey() == 1 ? "First" : "Stage " + e.getKey()) + " " + e.getValue()[0] + " task" + (e.getValue()[0] == 1 ? "" : "s")
                + (n > 1 ? ", together on " + n + " panes" : "") + " \u00b7 " + hours(e.getValue()[1]));
        }
        return out;
    }

    /** What Send types into the pane: its tasks in stage order with the board's ids, so the agent can find and update them. */
    static String sendText(MonitorPlan.Work w, String day) {
        List<MonitorPlan.Line> lines = new ArrayList<>();
        boolean staged = false;
        for (MonitorPlan.Line l : w.lines) {
            if (l.skip) continue;
            lines.add(l);
            if (l.stage > 1) staged = true;
        }
        StringBuilder rows = new StringBuilder();
        for (int i = 0; i < lines.size(); i++) {
            MonitorPlan.Line l = lines.get(i);
            if (i > 0) rows.append('\n');
            rows.append(i + 1).append(". ").append(staged ? "[stage " + l.stage + "] " : "").append(l.task)
                .append(l.taskId.isEmpty() ? "" : " (task " + l.taskId + ")").append(", about ").append(hours(l.minutes));
        }
        String rule = staged ? "\nStart with the lowest stage. Begin a later stage only when I say the earlier ones are done." : "";
        return "Plan for " + day + ", in this order:\n" + rows + rule;
    }

    /** "45 min", "2 h", "1 h 30 min". */
    static String hours(int min) {
        return min < 60 ? min + " min" : (min / 60) + " h" + (min % 60 > 0 ? " " + (min % 60) + " min" : "");
    }

    /** "Wed 11 Dec" from a YYYY-MM-DD, read as a local date; the text itself when it is not one. */
    static String dayLabel(String day) {
        String[] d = day.split("-");
        if (d.length != 3) return day;
        try {
            Calendar c = Calendar.getInstance();
            c.clear();
            c.set(Integer.parseInt(d[0]), Integer.parseInt(d[1]) - 1, Integer.parseInt(d[2]));
            return new SimpleDateFormat("EEE d MMM", Locale.getDefault()).format(c.getTime());
        } catch (NumberFormatException e) {
            return day;
        }
    }

    /** "3 tasks, 2 h, made 5m ago by qwen3". */
    static String summary(MonitorPlan.Plan p, long now) {
        String by = p.model == null ? "" : " by " + (p.model.isEmpty() ? "omp's default model" : p.model);
        String ago = PaneOrder.timeAgo(p.madeAt, now);
        return p.lines.size() + " task" + (p.lines.size() == 1 ? "" : "s") + ", " + hours(p.minutes()) + ", made " + ("now".equals(ago) ? "just now" : ago + " ago") + by;
    }

    /** What the line under a task says: where it goes, then project, time and the reason. */
    static String lineSub(MonitorPlan.Line l) {
        List<String> bits = new ArrayList<>();
        if (!l.project.isEmpty()) bits.add(l.project);
        bits.add(hours(l.minutes));
        if (!l.why.isEmpty()) bits.add(l.why);
        return (l.paneId.isEmpty() ? "\u2192 no pane yet" : "\u2192 " + l.pane) + " \u00b7 " + String.join(" \u00b7 ", bits);
    }
}
