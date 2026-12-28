package us.ninosh.empi;

import android.app.Activity;
import android.view.View;
import android.widget.LinearLayout;

import java.util.Arrays;
import java.util.List;

/** The Tasks screen's status and project filter. Shut it is one chip naming both; a tap lists them and picking one shuts it. */
final class TasksFilter {
    private static final String STATUS_KEY = "tasks-status";
    private static final String PROJECT_KEY = "tasks-project";

    private final Activity host;
    private final Palette p;
    private final Runnable changed;
    private final LinearLayout box;
    private final PaneListChips.Row projectRow;
    private final PaneListChips.Row statusRow;
    private boolean open;
    String status;
    /** What was asked for; the server's answer (a project that no longer exists falls back to the first) is what shows. */
    String project;

    TasksFilter(Activity host, Palette p, Runnable changed) {
        this.host = host;
        this.p = p;
        this.changed = changed;
        String s = PaneListPrefs.text(host, STATUS_KEY, "todo");
        status = Arrays.asList(TasksLogic.STATUSES).contains(s) ? s : "todo";
        project = PaneListPrefs.text(host, PROJECT_KEY, "");
        box = UiKit.column(host);
        projectRow = new PaneListChips.Row(host);
        statusRow = new PaneListChips.Row(host);
        box.addView(projectRow.view);
        box.addView(statusRow.view, UiKit.wide(host, 6));
    }

    View view() {
        return box;
    }

    void update(List<String> projects, String shown) {
        boolean choice = projects.size() > 1;
        projectRow.view.setVisibility(open && choice ? View.VISIBLE : View.GONE);
        if (projectRow.stale(open + "|" + shown + "|" + projects)) {
            if (open && choice) {
                projectRow.add(chip("All projects", "all".equals(shown), v -> pick(status, "all")));
                for (String name : projects) projectRow.add(chip(name, name.equals(shown), v -> pick(status, name)));
            }
        }
        if (!statusRow.stale(open + "|" + status + "|" + shown + "|" + choice)) return;
        if (!open) {
            statusRow.add(chip(TasksLogic.filterLabel(status, shown, projects.size()) + " \u25be", false, v -> toggle(true)));
            return;
        }
        for (String s : TasksLogic.STATUSES) statusRow.add(chip(s, s.equals(status), v -> pick(s, project)));
        statusRow.add(chip("\u00d7", false, v -> toggle(false)));
    }

    private View chip(String label, boolean pressed, View.OnClickListener go) {
        return PaneListChips.chip(host, p, label, pressed, go);
    }

    private void toggle(boolean on) {
        open = on;
        changed.run();
    }

    void pick(String nextStatus, String nextProject) {
        status = nextStatus;
        project = nextProject;
        PaneListPrefs.setText(host, STATUS_KEY, nextStatus);
        PaneListPrefs.setText(host, PROJECT_KEY, nextProject);
        open = false;
        changed.run();
    }

    /** What to loosen when a search found nothing. */
    View loosen(TasksLogic.Listing listing, Runnable clearSearch) {
        PaneListChips.Row row = new PaneListChips.Row(host);
        row.stale("loosen");
        if (!status.equals("all")) row.add(chip("Search all statuses", false, v -> pick("all", project)));
        if (listing != null && listing.projects.size() > 1 && !"all".equals(listing.project)) row.add(chip("All projects", false, v -> pick(status, "all")));
        row.add(chip("Clear search", false, v -> clearSearch.run()));
        return row.view;
    }
}
