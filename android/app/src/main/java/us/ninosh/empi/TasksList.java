package us.ninosh.empi;

import android.app.Activity;
import android.view.View;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.util.List;
import java.util.Map;
import java.util.Set;

/** The Tasks screen's groups: a label per project, a fold per feature, a row per task (web Tasks.tsx and TaskRow.tsx). */
final class TasksList {
    interface Rows {
        void feature(String key);

        void task(TasksLogic.Task task);

        /** The expanded part of the task that is open. */
        View panel(TasksLogic.Task task);
    }

    private TasksList() {}

    static void build(Activity host, Palette p, LinearLayout into, Map<String, Map<String, List<TasksLogic.Task>>> groups, boolean filtering,
                      Set<String> opened, String openId, Rows rows) {
        for (Map.Entry<String, Map<String, List<TasksLogic.Task>>> project : groups.entrySet()) {
            if (!project.getKey().isEmpty()) into.addView(UiKit.text(host, project.getKey().toUpperCase(), 12, p.accentText, true), UiKit.wide(host, 12));
            for (Map.Entry<String, List<TasksLogic.Task>> feature : project.getValue().entrySet()) {
                String key = project.getKey() + "/" + feature.getKey();
                boolean open = filtering || opened.contains(key);
                LinearLayout head = UiKit.row(host);
                head.setMinimumHeight(UiKit.dp(host, 48));
                head.setBackground(UiKit.glow(host, p, open ? p.accent : p.teal, open ? 0.16f : 0.08f, 16));
                head.setPadding(UiKit.dp(host, 12), 0, UiKit.dp(host, 10), 0);
                head.setClickable(true);
                head.setContentDescription((open ? "Fold " : "Unfold ") + feature.getKey());
                head.setOnClickListener(v -> rows.feature(key));
                head.addView(UiKit.text(host, (open ? "\u25be " : "\u25b8 ") + feature.getKey(), 14, p.text, true), new LinearLayout.LayoutParams(0, -2, 1));
                head.addView(UiKit.chip(host, p, String.valueOf(feature.getValue().size()), open ? p.accent : p.teal, false));
                head.setGravity(android.view.Gravity.CENTER_VERTICAL);
                into.addView(head, UiKit.wide(host, 6));
                if (!open) continue;
                for (TasksLogic.Task t : feature.getValue()) into.addView(row(host, p, t, t.id.equals(openId), rows), UiKit.wide(host, 6));
            }
        }
    }

    private static View row(Activity host, Palette p, TasksLogic.Task t, boolean open, Rows rows) {
        LinearLayout card = UiKit.column(host);
        boolean quiet = "todo".equals(t.status) || "done".equals(t.status);
        card.setBackground(p.k <= 0 ? UiKit.shape(host, p.surface, open ? p.accent : p.border, 1, 12)
            : UiKit.glow(host, p, open ? p.accent : hue(p, t.status), open ? 0.22f : quiet ? 0.07f : 0.15f, 16));
        int pad = UiKit.dp(host, 12);
        card.setPadding(pad, pad - UiKit.dp(host, 2), pad, pad - UiKit.dp(host, 2));
        LinearLayout top = UiKit.column(host);
        top.setClickable(true);
        top.setContentDescription((open ? "Close " : "Open ") + t.id);
        top.setOnClickListener(v -> rows.task(t));
        LinearLayout line = UiKit.row(host);
        TextView id = UiKit.text(host, t.id, 12, p.muted, true);
        line.addView(id, new LinearLayout.LayoutParams(0, -2, 1));
        line.addView(UiKit.chip(host, p, t.status, hue(p, t.status), false));
        top.addView(line);
        top.addView(UiKit.text(host, t.description, 14, p.text, false), UiKit.wide(host, 2));
        card.addView(top);
        if (open) card.addView(rows.panel(t), UiKit.wide(host, 6));
        return card;
    }

    private static int hue(Palette p, String status) {
        switch (status) {
            case "done":
                return p.ok;
            case "in-progress":
                return p.blue;
            case "blocked":
                return p.warn;
            case "failed":
                return p.bad;
            default:
                return p.muted;
        }
    }
}
