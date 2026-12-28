package us.ninosh.empi;

import android.app.Activity;
import android.view.View;

/** The Projects screen's one filter chip: All or Open now. Shut it names the filter; a tap lists the choices and picking one shuts it. */
final class ProjectsFilter {
    private final Activity host;
    private final Palette p;
    private final Runnable changed;
    private final PaneListChips.Row chips;
    private boolean choosing;
    boolean openOnly;

    ProjectsFilter(Activity host, Palette p, Runnable changed) {
        this.host = host;
        this.p = p;
        this.changed = changed;
        chips = new PaneListChips.Row(host);
    }

    View view() {
        return chips.view;
    }

    /** `clear` empties the search box too; `typed` says whether it holds anything. */
    void update(int total, int openCount, boolean typed, Runnable clear) {
        // nothing is open any more: the filter would hide every project
        if (openCount == 0) openOnly = false;
        boolean filtered = openOnly || typed;
        boolean show = openCount > 0 || filtered;
        chips.view.setVisibility(show ? View.VISIBLE : View.GONE);
        if (!show || !chips.stale(choosing + "|" + filtered + "|" + openOnly + "|" + total + "|" + openCount)) return;
        if (!choosing) {
            String label = openOnly ? "Open now \u00b7 " + openCount : "All \u00b7 " + total;
            chips.add(PaneListChips.chip(host, p, label + " \u25be", filtered, v -> choose(openOnly, true)));
            return;
        }
        chips.add(PaneListChips.chip(host, p, "All \u00b7 " + total, !openOnly, v -> choose(false, false)));
        chips.add(PaneListChips.chip(host, p, "Open now \u00b7 " + openCount, openOnly, v -> choose(true, false)));
        if (filtered) chips.add(PaneListChips.chip(host, p, "Clear filters", false, v -> {
            clear.run();
            choose(false, false);
        }));
        chips.add(PaneListChips.chip(host, p, "\u00d7", false, v -> choose(openOnly, false)));
    }

    private void choose(boolean only, boolean list) {
        openOnly = only;
        choosing = list;
        changed.run();
    }
}
