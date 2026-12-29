package us.ninosh.empi;

import android.app.Activity;
import android.view.View;
import android.widget.AdapterView;
import android.widget.ArrayAdapter;
import android.widget.Button;
import android.widget.HorizontalScrollView;
import android.widget.LinearLayout;
import android.widget.Spinner;
import android.widget.TextView;

import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

/** What a tapped task offers: set its status, hand it to a running agent, read what the board knows and add a note (web TaskRow.tsx, TaskDetailView.tsx). */
final class TaskPanel {
    /** What the screen holds for the one task that is open. */
    static final class State {
        String openId;
        String pick;
        String message;
        boolean failed;
        /** The pane a send went to, so the note can offer to open it. */
        String sentTo;
        JSONObject detail;
        String detailError;
        String noteText = "";
        boolean noteBusy;
        String noteError;
        List<PaneInfo> panes;

        String paneKey() {
            StringBuilder b = new StringBuilder();
            // what the agent is doing is part of the key, or the activity strip would stay as first drawn
            if (panes != null) for (PaneInfo q : panes) {
                b.append(q.id).append(q.status).append(q.agent);
                for (String f : ACTIVITY) b.append('|').append(q.raw.opt(f));
            }
            return b.toString();
        }

        void close(String id) {
            openId = id;
            message = null;
            failed = false;
            sentTo = null;
            detail = null;
            detailError = null;
            noteText = "";
            noteError = null;
        }
    }

    private static final String[] ACTIVITY = {"activity", "tool", "jobs", "subs"};

    interface Actions {
        void status(String status);

        void send(PaneInfo target);

        void openPane(String id);

        void addNote();
    }

    private TaskPanel() {}

    static View build(Activity host, Palette p, TasksLogic.Task task, String project, State s, Actions a) {
        LinearLayout box = UiKit.column(host);
        LinearLayout chips = UiKit.row(host);
        HorizontalScrollView scroll = new HorizontalScrollView(host);
        scroll.setHorizontalScrollBarEnabled(false);
        scroll.addView(chips);
        for (String st : TasksLogic.SETTABLE) {
            TextView c = PaneListChips.chip(host, p, st, task.status.equals(st), v -> {
                if (!task.status.equals(st)) a.status(st);
            });
            chips.addView(c, UiKit.lp(-2, -2, 0, 0, UiKit.dp(host, 8), 0));
        }
        box.addView(scroll, UiKit.wide(host, 4));
        List<PaneInfo> targets = s.panes == null ? new ArrayList<>() : TasksLogic.targets(s.panes, project);
        if (targets.isEmpty()) {
            box.addView(PaneTxFoot.note(host, s.panes == null ? "Looking for agents\u2026" : "No agent is running to send this to.", p.muted), UiKit.wide(host, 6));
        } else {
            box.addView(sendRow(host, p, targets, s, a), UiKit.wide(host, 6));
        }
        if (s.message != null) box.addView(message(host, p, s, a), UiKit.wide(host, 6));
        box.addView(detail(host, p, s), UiKit.wide(host, 8));
        box.addView(noteBox(host, p, s, a), UiKit.wide(host, 8));
        return box;
    }

    private static View sendRow(Activity host, Palette p, List<PaneInfo> targets, State s, Actions a) {
        LinearLayout row = UiKit.row(host);
        Spinner pick = new Spinner(host);
        String[] names = new String[targets.size()];
        int at = 0;
        for (int i = 0; i < names.length; i++) {
            PaneInfo t = targets.get(i);
            names[i] = t.title() + " \u00b7 " + t.agent + " \u00b7 " + t.status;
            if (t.id.equals(s.pick)) at = i;
        }
        pick.setAdapter(new ArrayAdapter<>(host, android.R.layout.simple_spinner_dropdown_item, names));
        pick.setSelection(at);
        pick.setContentDescription("Agent to send to");
        row.addView(pick, new LinearLayout.LayoutParams(0, -2, 1));
        row.addView(UiKit.button(host, p, "Send to agent", UiKit.PRIMARY, v -> a.send(targets.get(pick.getSelectedItemPosition()))));
        // whether that agent is free to take it: what it did lately and what it runs now
        PaneHeadActivity strip = new PaneHeadActivity(host, p);
        strip.update(targets.get(at), System.currentTimeMillis());
        LinearLayout box = UiKit.column(host);
        box.addView(row);
        box.addView(strip.view(), UiKit.wide(host, 6));
        pick.setOnItemSelectedListener(new AdapterView.OnItemSelectedListener() {
            @Override
            public void onItemSelected(AdapterView<?> parent, View view, int i, long id) {
                s.pick = targets.get(i).id;
                strip.update(targets.get(i), System.currentTimeMillis());
            }

            @Override
            public void onNothingSelected(AdapterView<?> parent) {}
        });
        return box;
    }

    private static View message(Activity host, Palette p, State s, Actions a) {
        LinearLayout row = UiKit.row(host);
        row.addView(UiKit.text(host, s.message, 13, s.failed ? p.bad : p.muted, false), new LinearLayout.LayoutParams(0, -2, 1));
        if (s.sentTo != null) {
            String id = s.sentTo;
            row.addView(UiKit.button(host, p, "Open pane", UiKit.PLAIN, v -> a.openPane(id)));
        }
        return row;
    }

    private static View detail(Activity host, Palette p, State s) {
        LinearLayout box = UiKit.column(host);
        if (s.detail == null) {
            box.addView(PaneTxFoot.note(host, s.detailError != null ? s.detailError : "Loading\u2026", s.detailError != null ? p.bad : p.muted));
            return box;
        }
        for (String[] f : TasksLogic.facts(s.detail)) {
            LinearLayout line = UiKit.row(host);
            line.addView(UiKit.text(host, f[0], 12, p.muted, false), new LinearLayout.LayoutParams(UiKit.dp(host, 76), -2));
            line.addView(UiKit.text(host, f[1], 13, p.text, false), new LinearLayout.LayoutParams(0, -2, 1));
            box.addView(line, UiKit.wide(host, 2));
        }
        String notes = s.detail.isNull("notes") ? null : s.detail.optString("notes", null);
        box.addView(UiKit.text(host, notes == null ? "No notes yet." : notes, 13, notes == null ? p.muted : p.text, false), UiKit.wide(host, 6));
        if (notes != null) {
            Button copy = PaneReplyCopy.button(host, p, "Copy notes", () -> notes);
            box.addView(copy, UiKit.wide(host, 4));
        }
        return box;
    }

    private static View noteBox(Activity host, Palette p, State s, Actions a) {
        LinearLayout box = UiKit.column(host);
        GhostBox ghost = new GhostBox(host, p, "Add a note", true);
        ComposeField field = ghost.field();
        field.setMinLines(2);
        field.setText(s.noteText);
        field.setContentDescription("Add a note");
        Button add = UiKit.button(host, p, s.noteBusy ? "Adding\u2026" : "Add", UiKit.PRIMARY, v -> a.addNote());
        add.setEnabled(!s.noteBusy && !s.noteText.trim().isEmpty());
        // typing changes only the stored text and the Add button; a redraw here would drop the keyboard
        field.changed(() -> {
            s.noteText = field.getText().toString();
            add.setEnabled(!s.noteBusy && !s.noteText.trim().isEmpty());
        });
        box.addView(ghost.view(), UiKit.lp(-1, -2, 0, 0, 0, 0));
        box.addView(add, UiKit.wide(host, 4));
        if (s.noteError != null) box.addView(UiKit.text(host, s.noteError, 13, p.bad, false), UiKit.wide(host, 4));
        return box;
    }
}
