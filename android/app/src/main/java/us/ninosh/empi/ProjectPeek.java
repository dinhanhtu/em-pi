package us.ninosh.empi;

import android.app.Activity;
import android.net.Uri;
import android.text.TextUtils;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.util.HashMap;
import java.util.Map;
import java.util.function.Consumer;

/**
 * The project row that is open in the Projects list: its git state, the panes working in it and its latest sessions, read each time the row
 * opens (web ProjectDetail.tsx). One row is open at a time, so the list keeps its length.
 */
final class ProjectPeek {
    private final Activity host;
    private final Palette p;
    private final Runnable redraw;
    private final Map<String, ProjectsLogic.Detail> read = new HashMap<>();
    private final Map<String, String> failed = new HashMap<>();
    private String open;

    ProjectPeek(Activity host, Palette p, Runnable redraw) {
        this.host = host;
        this.p = p;
        this.redraw = redraw;
    }

    boolean isOpen(String name) {
        return name.equals(open);
    }

    /** What the list redraws on: which row is open and whether its detail has arrived. */
    String stamp() {
        return open + ":" + (open != null && read.containsKey(open)) + ":" + (open == null ? "" : failed.get(open));
    }

    void toggle(String name) {
        open = name.equals(open) ? null : name;
        if (open != null) load(name);
        redraw.run();
    }

    /** Under an open row. `shell` is the old tap of the row: a shell pane in the project. */
    void add(LinearLayout card, String name, boolean busy, Consumer<String> openPane, Consumer<String> openSession, Runnable shell) {
        if (!isOpen(name)) return;
        ProjectsLogic.Detail d = read.get(name);
        String bad = failed.get(name);
        if (bad != null) card.addView(PaneTxFoot.note(host, bad, p.bad));
        else if (d == null) card.addView(PaneTxFoot.note(host, "Reading\u2026", p.muted));
        else {
            card.addView(UiKit.text(host, "Git", 12, p.muted, true), UiKit.wide(host, 8));
            if (d.git == null) card.addView(UiKit.text(host, "Not a git repository.", 13, p.muted, false));
            else {
                card.addView(UiKit.text(host, d.git, 14, p.text, false));
                if (d.commit != null) card.addView(UiKit.text(host, d.commit, 12, p.muted, false));
            }
            card.addView(UiKit.text(host, "Panes", 12, p.muted, true), UiKit.wide(host, 8));
            if (d.panes.isEmpty()) card.addView(UiKit.text(host, "None open.", 13, p.muted, false));
            for (String[] pane : d.panes) card.addView(link(pane[1], pane[2], v -> openPane.accept(pane[0])));
            card.addView(UiKit.text(host, "Recent sessions", 12, p.muted, true), UiKit.wide(host, 8));
            if (d.sessions.isEmpty()) card.addView(UiKit.text(host, "None yet.", 13, p.muted, false));
            for (String[] s : d.sessions) {
                if (DashboardLink.validView("session/" + s[0])) card.addView(link(s[1], s[2], v -> openSession.accept(s[0])));
            }
        }
        Button b = UiKit.button(host, p, "Open a shell here", UiKit.PLAIN, v -> shell.run());
        b.setEnabled(!busy);
        card.addView(b, UiKit.wide(host, 8));
    }

    private View link(String title, String tail, View.OnClickListener go) {
        LinearLayout row = UiKit.row(host);
        row.setMinimumHeight(UiKit.dp(host, 44));
        row.setGravity(Gravity.CENTER_VERTICAL);
        row.setClickable(true);
        row.setOnClickListener(go);
        UsageTouch.named(row, "Open from the project peek");
        TextView name = UiKit.text(host, title, 14, p.text, false);
        name.setSingleLine(true);
        name.setEllipsize(TextUtils.TruncateAt.END);
        row.addView(name, new LinearLayout.LayoutParams(0, -2, 1));
        row.addView(UiKit.text(host, tail, 12, p.muted, false), UiKit.lp(-2, -2, UiKit.dp(host, 8), 0, 0, 0));
        return row;
    }

    private void load(String name) {
        read.remove(name);
        failed.remove(name);
        Bg.run(host, () -> new ProjectsLogic.Detail(NativeApi.get(host, "/api/projects/detail?name=" + Uri.encode(name)), System.currentTimeMillis()), (got, e) -> {
            if (got != null) read.put(name, got);
            else failed.put(name, e == null || e.getMessage() == null ? "Could not read this project." : e.getMessage());
            redraw.run();
        });
    }
}
