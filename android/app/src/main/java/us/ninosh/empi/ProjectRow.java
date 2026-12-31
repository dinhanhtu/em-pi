package us.ninosh.empi;

import android.app.Activity;
import android.view.View;
import android.widget.Button;
import android.widget.HorizontalScrollView;
import android.widget.LinearLayout;

/** One project of the Projects screen: its name (a tap opens its git state, panes and sessions in place), what is open in it, the Start menu and the issues box (web Projects.tsx). */
final class ProjectRow {
    /** What the screen is doing right now; at most one project is opening, and one menu or note box is open. */
    static final class State {
        String opening;
        /** The open's reply never came, so the screen is watching whether the window landed. */
        String checking;
        String menu;
        String noting;
        String failName;
        String failNote;
        String noteText = "";
        boolean noteBusy;

        boolean busy() {
            return opening != null || checking != null;
        }
    }

    interface Actions {
        /** A tap on the row: open its git state, panes and sessions in place, or shut them. */
        void peek(String name);

        void openPane(String id);

        void openSession(String id);

        void open(StewardAtProjects.Project project, String agent, boolean console);

        void menu(String name);

        void issues(String name);

        void send(StewardAtProjects.Project project);
    }

    private ProjectRow() {}

    static View build(Activity host, Palette p, ProjectsLogic.Entry e, State s, Actions a, ProjectPeek peek) {
        StewardAtProjects.Project project = e.project;
        LinearLayout card = UiKit.column(host);
        card.setBackground(UiKit.shape(host, e.project.open > 0 ? p.wash(p.ok, 0.12f) : p.surface, p.border, 1, 12));
        int pad = UiKit.dp(host, 12);
        card.setPadding(pad, pad - UiKit.dp(host, 2), pad, pad - UiKit.dp(host, 2));
        LinearLayout top = UiKit.row(host);
        LinearLayout name = UiKit.column(host);
        name.setMinimumHeight(UiKit.dp(host, 44));
        name.setClickable(true);
        name.setOnClickListener(v -> a.peek(project.name));
        name.setContentDescription((peek.isOpen(project.name) ? "Hide " : "Show ") + project.name);
        name.addView(UiKit.text(host, project.name, 15, p.text, true));
        name.addView(UiKit.text(host, ProjectsLogic.sub(e), 12, p.muted, false));
        top.addView(name, new LinearLayout.LayoutParams(0, -2, 1));
        if (project.name.equals(s.opening) || project.name.equals(s.checking)) {
            top.addView(UiKit.text(host, project.name.equals(s.opening) ? "Opening\u2026" : "Checking\u2026", 13, p.muted, false));
        } else if (!project.name.equals(s.menu)) {
            Button start = UiKit.button(host, p, "Start \u25be", UiKit.PLAIN, v -> a.menu(project.name));
            start.setEnabled(!s.busy());
            start.setContentDescription("Start something in " + project.name);
            top.addView(start);
        }
        card.addView(top);
        peek.add(card, project.name, s.busy(), a::openPane, a::openSession, () -> a.open(project, null, false));
        if (project.name.equals(s.menu)) card.addView(menu(host, p, project, s, a));
        if (project.name.equals(s.failName)) card.addView(UiKit.text(host, s.failNote, 13, p.bad, false), UiKit.wide(host, 4));
        if (project.name.equals(s.noting)) card.addView(noteBox(host, p, project, s, a), UiKit.wide(host, 8));
        return card;
    }

    private static View menu(Activity host, Palette p, StewardAtProjects.Project project, State s, Actions a) {
        HorizontalScrollView scroll = new HorizontalScrollView(host);
        scroll.setHorizontalScrollBarEnabled(false);
        LinearLayout row = UiKit.row(host);
        scroll.addView(row);
        row.addView(item(host, p, "console", "Open " + project.name + " in a terminal", !s.busy(), v -> a.open(project, null, true)));
        for (String agent : ProjectsLogic.AGENTS) {
            row.addView(item(host, p, agent, "Open " + project.name + " and start " + agent, !s.busy(), v -> a.open(project, agent, false)));
        }
        row.addView(item(host, p, "issues", "Send issues to " + project.name, !s.busy(), v -> a.issues(project.name)));
        row.addView(item(host, p, "\u00d7", "Hide the list", true, v -> a.menu(null)));
        return scroll;
    }

    private static Button item(Activity host, Palette p, String label, String description, boolean enabled, View.OnClickListener go) {
        Button b = UiKit.button(host, p, label, UiKit.PLAIN, go);
        b.setEnabled(enabled);
        b.setContentDescription(description);
        return b;
    }

    private static View noteBox(Activity host, Palette p, StewardAtProjects.Project project, State s, Actions a) {
        LinearLayout box = UiKit.column(host);
        ComposeField field = new ComposeField(host, p, "Issues you found in " + project.name + ", one per line");
        field.setMinLines(4);
        field.setText(s.noteText);
        field.setContentDescription("Issues to send to " + project.name);
        box.addView(field, UiKit.lp(-1, -2, 0, 0, 0, 0));
        LinearLayout actions = UiKit.row(host);
        Button cancel = UiKit.button(host, p, "Cancel", UiKit.PLAIN, v -> a.issues(null));
        Button send = UiKit.button(host, p, s.noteBusy ? "Sending\u2026" : "Send", UiKit.PRIMARY, v -> a.send(project));
        send.setEnabled(!s.noteBusy && !s.noteText.trim().isEmpty());
        // typing changes only the stored text and the Send button; a redraw here would drop the keyboard
        field.changed(() -> {
            s.noteText = field.getText().toString();
            send.setEnabled(!s.noteBusy && !s.noteText.trim().isEmpty());
        });
        actions.addView(cancel);
        actions.addView(send);
        box.addView(actions, UiKit.wide(host, 4));
        return box;
    }
}
